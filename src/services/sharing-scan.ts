import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { errorMessage, graphStatus } from "@/lib/api-error";
import { getAppOnlyGraphToken } from "@/lib/graph-app";
import { grantsFromPermission } from "@/lib/sharing";
import {
  forEachDriveItem, isOneDriveUrl, listAllSites, listItemPermissions, listSiteDrives, type DeltaItem, type SpDrive,
  type SpSite,
} from "@/services/graph/sharing";

/**
 * Analyse des partages SharePoint / OneDrive en tâche de fond.
 *
 * Parcourt chaque bibliothèque de chaque site (delta complet, jeton app-only Sites.Read.All, lecture
 * seule), lit les permissions des seuls éléments partagés explicitement et enregistre une ligne par
 * destinataire. Sur un grand tenant l'analyse dure plusieurs dizaines de minutes : l'écran lit la
 * dernière analyse terminée et suit la progression de celle en cours.
 */

const SITE_CONCURRENCY = 4;
const PERMISSION_CONCURRENCY = 4;
/** Analyses terminées conservées (les plus anciennes sont supprimées avec leurs lignes). */
const KEEP_SCANS = 3;
/** Au-delà, une analyse « en cours » que ce processus n'exécute pas est considérée interrompue. */
const STALE_MS = 5 * 60 * 1000;

const globalForScan = globalThis as unknown as { sharingScanId?: string | null };

async function pool<T>(items: readonly T[], size: number, run: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) await run(items[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
}

/** Chemin d'un élément dans sa bibliothèque, reconstruit à partir des dossiers vus pendant le delta. */
function pathOf(item: DeltaItem, folders: Map<string, { name: string; parent?: string }>, rootId: string | null): string {
  const parts = [item.name ?? ""];
  let parent = item.parentReference?.id;
  for (let depth = 0; parent && parent !== rootId && depth < 64; depth++) {
    const folder = folders.get(parent);
    if (!folder) break;
    parts.unshift(folder.name);
    parent = folder.parent;
  }
  return "/" + parts.join("/");
}

interface SiteResult {
  items: number;
  rows: Omit<Prisma.SharingEntryCreateManyInput, "scanId">[];
}

async function scanDrive(token: string, site: SpSite, drive: SpDrive, domains: ReadonlySet<string>, out: SiteResult) {
  const folders = new Map<string, { name: string; parent?: string }>();
  const shared: DeltaItem[] = [];
  let rootId: string | null = null;

  await forEachDriveItem(token, drive.id, async (items) => {
    for (const item of items) {
      if (item.deleted) continue;
      out.items++;
      if (item.root) { rootId = item.id; continue; }
      if (item.folder) folders.set(item.id, { name: item.name ?? "", parent: item.parentReference?.id });
      if (item.shared) shared.push(item);
    }
  });

  const oneDrive = isOneDriveUrl(site.webUrl);
  const owner = oneDrive ? drive.owner?.user : undefined;
  await pool(shared, PERMISSION_CONCURRENCY, async (item) => {
    let permissions;
    try {
      permissions = await listItemPermissions(token, drive.id, item.id);
    } catch (error) {
      if (graphStatus(error) === 404) return; // élément supprimé entre-temps
      throw error;
    }
    for (const permission of permissions) {
      for (const grant of grantsFromPermission(permission, domains)) {
        out.rows.push({
          ...grant,
          expiresAt: grant.expiresAt ? new Date(grant.expiresAt) : null,
          siteName: site.displayName || site.name || site.webUrl,
          siteUrl: site.webUrl,
          isOneDrive: oneDrive,
          ownerId: owner?.id ?? null,
          ownerName: owner?.displayName ?? null,
          ownerEmail: owner?.email ?? null,
          driveName: drive.name,
          itemId: item.id,
          itemName: item.name ?? "",
          itemPath: pathOf(item, folders, rootId),
          itemUrl: item.webUrl ?? null,
          isFolder: Boolean(item.folder),
        });
      }
    }
  });
}

async function runScan(scanId: string, includeOneDrive: boolean, domains: ReadonlySet<string>): Promise<void> {
  globalForScan.sharingScanId = scanId;
  try {
    const token = await getAppOnlyGraphToken();
    let sites: SpSite[];
    try {
      sites = await listAllSites(token);
    } catch (error) {
      if (graphStatus(error) === 403) {
        throw new Error("Permission applicative Sites.Read.All absente ou non consentie (inventaire des sites impossible).");
      }
      throw error;
    }
    if (!includeOneDrive) sites = sites.filter((s) => !isOneDriveUrl(s.webUrl));
    await prisma.sharingScan.update({ where: { id: scanId }, data: { sitesTotal: sites.length } });

    await pool(sites, SITE_CONCURRENCY, async (site) => {
      // Jeton relu à chaque site : l'analyse peut dépasser la durée de vie d'un jeton (1 h).
      const siteToken = await getAppOnlyGraphToken();
      const result: SiteResult = { items: 0, rows: [] };
      let failed = false;
      try {
        for (const drive of await listSiteDrives(siteToken, site.id)) {
          await scanDrive(siteToken, site, drive, domains, result);
        }
      } catch (error) {
        failed = true;
        console.error(`[sharing-scan] site ignoré (${graphStatus(error) ?? "erreur"}):`, errorMessage(error).slice(0, 160));
      }
      if (result.rows.length > 0) {
        await prisma.sharingEntry.createMany({
          data: result.rows.map((r) => ({ ...r, scanId })),
        });
      }
      await prisma.sharingScan.update({
        where: { id: scanId },
        data: {
          sitesDone: { increment: 1 },
          sitesFailed: { increment: failed ? 1 : 0 },
          itemsScanned: { increment: result.items },
          sharesFound: { increment: result.rows.length },
        },
      });
    });

    await prisma.sharingScan.update({ where: { id: scanId }, data: { status: "completed", finishedAt: new Date() } });
    const old = await prisma.sharingScan.findMany({
      where: { status: { not: "running" } },
      orderBy: { startedAt: "desc" },
      skip: KEEP_SCANS,
      select: { id: true },
    });
    if (old.length > 0) await prisma.sharingScan.deleteMany({ where: { id: { in: old.map((s) => s.id) } } });
  } catch (error) {
    console.error("[sharing-scan] échec:", errorMessage(error).slice(0, 200));
    await prisma.sharingScan
      .update({ where: { id: scanId }, data: { status: "failed", error: errorMessage(error).slice(0, 500), finishedAt: new Date() } })
      .catch(() => undefined);
  } finally {
    globalForScan.sharingScanId = null;
  }
}

/** Marque comme interrompue une analyse « en cours » qui ne tourne plus (redémarrage du serveur). */
async function closeStaleScans(): Promise<void> {
  await prisma.sharingScan.updateMany({
    where: {
      status: "running",
      id: { not: globalForScan.sharingScanId ?? "" },
      updatedAt: { lt: new Date(Date.now() - STALE_MS) },
    },
    data: { status: "failed", error: "Analyse interrompue (redémarrage du serveur).", finishedAt: new Date() },
  });
}

const SCAN_SELECT = {
  id: true, status: true, startedBy: true, includeOneDrive: true, sitesTotal: true, sitesDone: true,
  sitesFailed: true, itemsScanned: true, sharesFound: true, error: true, startedAt: true, finishedAt: true,
} as const;

/** Dernière analyse (quel que soit son état) et dernière analyse terminée. */
export async function getScanStatus() {
  await closeStaleScans();
  const [latest, completed] = await Promise.all([
    prisma.sharingScan.findFirst({ orderBy: { startedAt: "desc" }, select: SCAN_SELECT }),
    prisma.sharingScan.findFirst({ where: { status: "completed" }, orderBy: { startedAt: "desc" }, select: SCAN_SELECT }),
  ]);
  return { latest, completed };
}

/** Lance une analyse en tâche de fond ; null si une analyse est déjà en cours. */
export async function startSharingScan(options: { startedBy: string; includeOneDrive: boolean; domains: string[] }) {
  await closeStaleScans();
  const running = await prisma.sharingScan.findFirst({ where: { status: "running" }, select: { id: true } });
  if (running || globalForScan.sharingScanId) return null;
  const scan = await prisma.sharingScan.create({
    data: { startedBy: options.startedBy, includeOneDrive: options.includeOneDrive, domains: options.domains },
    select: SCAN_SELECT,
  });
  void runScan(scan.id, options.includeOneDrive, new Set(options.domains));
  return scan;
}

/** Lignes de la dernière analyse terminée. */
export async function loadLatestEntries() {
  const scan = await prisma.sharingScan.findFirst({ where: { status: "completed" }, orderBy: { startedAt: "desc" }, select: SCAN_SELECT });
  if (!scan) return { scan: null, entries: [] };
  const entries = await prisma.sharingEntry.findMany({ where: { scanId: scan.id }, orderBy: [{ siteName: "asc" }, { itemPath: "asc" }] });
  return { scan, entries };
}
