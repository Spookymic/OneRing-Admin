import { queryOptions } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import type { SharingResponse, SharingStatusResponse } from "@/lib/sharing";

/** État de l'analyse : suivi toutes les 5 s tant qu'une analyse tourne. */
export const sharingStatusQuery = queryOptions({
  queryKey: ["sharing-scan"],
  queryFn: () => apiFetch<SharingStatusResponse>("/api/sharepoint/sharing/scan"),
  refetchInterval: (q) => (q.state.data?.latest?.status === "running" ? 5000 : false),
});

/** Partages de la dernière analyse terminée (`all` : y compris les partages internes sans problème). */
export const sharingQuery = (all: boolean) =>
  queryOptions({
    queryKey: ["sharing", all],
    queryFn: () => apiFetch<SharingResponse>(`/api/sharepoint/sharing${all ? "?all=1" : ""}`),
    staleTime: 5 * 60 * 1000,
  });
