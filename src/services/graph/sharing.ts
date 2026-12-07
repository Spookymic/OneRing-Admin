import { graphFetch, graphFetchAll } from "@/lib/graph";
import type { GraphPermission } from "@/lib/sharing";

/**
 * Lecture des partages SharePoint / OneDrive.
 *
 * L'inventaire de tous les sites (`/sites/getAllSites`) et la lecture des bibliothèques de tous les
 * OneDrive n'existent qu'en APP-ONLY : ces fonctions reçoivent le jeton applicatif (Sites.Read.All),
 * en lecture seule. Seuls les domaines vérifiés sont lus avec le jeton délégué du compte connecté.
 */

export interface SpSite {
  id: string;
  displayName?: string;
  name?: string;
  webUrl: string;
}

export interface SpDrive {
  id: string;
  name: string;
  owner?: { user?: { id?: string; displayName?: string; email?: string } };
}

export interface DeltaItem {
  id: string;
  name?: string;
  webUrl?: string;
  root?: object;
  folder?: object;
  file?: object;
  shared?: object;
  deleted?: object;
  parentReference?: { id?: string };
}

export const isOneDriveUrl = (url: string) => /-my\.sharepoint\.[a-z.]+\//i.test(url);

export function listAllSites(appToken: string): Promise<SpSite[]> {
  return graphFetchAll<SpSite>(appToken, "/sites/getAllSites?$select=id,displayName,name,webUrl&$top=200");
}

export function listSiteDrives(appToken: string, siteId: string): Promise<SpDrive[]> {
  return graphFetchAll<SpDrive>(appToken, `/sites/${encodeURIComponent(siteId)}/drives?$select=id,name,owner`);
}

/**
 * Parcourt tous les éléments d'une bibliothèque (delta complet). Avec `hierarchicalsharing`, la
 * facette `shared` n'est présente que sur les éléments partagés explicitement : seuls ceux-là
 * nécessitent la lecture de leurs permissions.
 */
export async function forEachDriveItem(
  appToken: string,
  driveId: string,
  onPage: (items: DeltaItem[]) => Promise<void>
): Promise<void> {
  let url: string | undefined =
    `/drives/${encodeURIComponent(driveId)}/root/delta?$select=id,name,webUrl,root,folder,file,shared,deleted,parentReference`;
  const headers = { Prefer: "hierarchicalsharing" };
  while (url) {
    const page: { value?: DeltaItem[]; "@odata.nextLink"?: string } = await graphFetch(appToken, url, { headers });
    await onPage(page.value ?? []);
    url = page["@odata.nextLink"];
  }
}

export function listItemPermissions(appToken: string, driveId: string, itemId: string): Promise<GraphPermission[]> {
  return graphFetchAll<GraphPermission>(
    appToken,
    `/drives/${encodeURIComponent(driveId)}/items/${encodeURIComponent(itemId)}/permissions`
  );
}

/** Domaines vérifiés du tenant (jeton délégué, Organization.Read.All). */
export async function listVerifiedDomains(accessToken: string): Promise<string[]> {
  const res = await graphFetch<{ value: { verifiedDomains?: { name: string }[] }[] }>(
    accessToken,
    "/organization?$select=verifiedDomains"
  );
  return res.value.flatMap((o) => o.verifiedDomains ?? []).map((d) => d.name.toLowerCase());
}
