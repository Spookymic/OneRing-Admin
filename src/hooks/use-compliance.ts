import { queryOptions } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import type { DevicesComplianceResponse, PurviewResponse, SecureScoreResponse } from "@/lib/compliance";

/** Requêtes de l'écran Conformité : une par onglet, chargée à l'ouverture de l'onglet. */
const STALE = 10 * 60 * 1000;

export const complianceDevicesQuery = queryOptions({
  queryKey: ["compliance", "devices"],
  queryFn: () => apiFetch<DevicesComplianceResponse>("/api/compliance/devices"),
  staleTime: STALE,
});

export const secureScoreQuery = queryOptions({
  queryKey: ["compliance", "secure-score"],
  queryFn: () => apiFetch<SecureScoreResponse>("/api/compliance/secure-score"),
  staleTime: STALE,
});

export const purviewQuery = queryOptions({
  queryKey: ["compliance", "purview"],
  queryFn: () => apiFetch<PurviewResponse>("/api/compliance/purview"),
  staleTime: STALE,
});
