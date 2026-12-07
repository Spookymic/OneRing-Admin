import type { SharingEntry } from "@prisma/client";
import type { ShareEntry, SharingScanInfo } from "@/lib/sharing";

/** Ligne `sharing_scans` (dates Prisma) → réponse JSON. */
export function toScanInfo(s: {
  id: string; status: string; startedBy: string; includeOneDrive: boolean; sitesTotal: number; sitesDone: number;
  sitesFailed: number; itemsScanned: number; sharesFound: number; error: string | null; startedAt: Date; finishedAt: Date | null;
}): SharingScanInfo {
  return {
    ...s,
    status: s.status as SharingScanInfo["status"],
    startedAt: s.startedAt.toISOString(),
    finishedAt: s.finishedAt?.toISOString() ?? null,
  };
}

/** Ligne `sharing_entries` → partage (dates en ISO, énumérations typées). */
export function toShareEntry(row: SharingEntry): ShareEntry {
  return {
    id: row.id, siteName: row.siteName, siteUrl: row.siteUrl, isOneDrive: row.isOneDrive, ownerId: row.ownerId,
    ownerName: row.ownerName, ownerEmail: row.ownerEmail, driveName: row.driveName, itemId: row.itemId,
    itemName: row.itemName, itemPath: row.itemPath, itemUrl: row.itemUrl, isFolder: row.isFolder,
    permissionId: row.permissionId, linkScope: row.linkScope, linkType: row.linkType, roles: row.roles,
    hasPassword: row.hasPassword, granteeId: row.granteeId, granteeName: row.granteeName, granteeEmail: row.granteeEmail,
    granteeLogin: row.granteeLogin, external: row.external, sharedBy: row.sharedBy,
    kind: row.kind as ShareEntry["kind"],
    granteeKind: row.granteeKind as ShareEntry["granteeKind"],
    externalReason: row.externalReason as ShareEntry["externalReason"],
    expiresAt: row.expiresAt?.toISOString() ?? null,
  };
}
