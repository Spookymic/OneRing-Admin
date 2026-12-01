import { graphFetch, graphFetchAll } from "@/lib/graph";
import type { ElevationAction, ElevationRequest } from "@/lib/elevations";

/**
 * Demandes d'élévation Intune EPM — API Graph **beta** uniquement (pas d'équivalent v1.0).
 * Permission déléguée : DeviceManagementConfiguration.Read.All (lecture) / ReadWrite.All (décisions),
 * plus la permission Intune « Endpoint Privilege Management Elevation Requests » du compte connecté.
 * Intune ne conserve les demandes que 30 jours.
 */
const BASE = "https://graph.microsoft.com/beta/deviceManagement/elevationRequests";

export async function listElevationRequests(accessToken: string): Promise<ElevationRequest[]> {
  const items = await graphFetchAll<ElevationRequest>(accessToken, BASE);
  return items.sort((a, b) => (b.requestCreatedDateTime ?? "").localeCompare(a.requestCreatedDateTime ?? ""));
}

/**
 * Relit une demande. `GET elevationRequests/{id}` répond 404 (UnknownError) en beta alors que la
 * demande existe : on passe par la collection filtrée sur l'identifiant, qui fonctionne.
 */
export async function getElevationRequest(accessToken: string, id: string): Promise<ElevationRequest> {
  const filter = encodeURIComponent(`id eq '${id.replace(/'/g, "''")}'`);
  const res = await graphFetch<{ value: ElevationRequest[] }>(accessToken, `${BASE}?$filter=${filter}`);
  const request = res.value.find((r) => r.id === id);
  if (!request) throw new Error(`[404] Demande d'élévation introuvable (expirée ou purgée par Intune).`);
  return request;
}

/** Approuve, refuse ou révoque une demande (la justification est enregistrée dans Intune). */
export async function decideElevationRequest(
  accessToken: string,
  id: string,
  action: ElevationAction,
  reviewerJustification: string
): Promise<void> {
  await graphFetch(accessToken, `${BASE}/${encodeURIComponent(id)}/${action}`, {
    method: "POST",
    body: JSON.stringify({ reviewerJustification }),
  });
}
