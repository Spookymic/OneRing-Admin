import { queryOptions } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import type { ElevationsResponse } from "@/lib/elevations";

/** Fréquence de vérification des nouvelles demandes d'élévation (Graph n'offre pas d'abonnement). */
export const ELEVATIONS_POLL_MS = 60_000;

/**
 * Demandes d'élévation EPM, partagées par l'écran Élévations, le badge du menu et la surveillance
 * du shell : un seul appel par minute. L'interrogation s'arrête si l'API est indisponible
 * (licence EPM ou permission absente).
 */
export const elevationsQuery = queryOptions({
  queryKey: ["elevations"],
  queryFn: () => apiFetch<ElevationsResponse>("/api/elevations"),
  staleTime: ELEVATIONS_POLL_MS / 2,
  refetchInterval: (query) => (query.state.data?.supported === false ? false : ELEVATIONS_POLL_MS),
  refetchIntervalInBackground: true,
  retry: 1,
});
