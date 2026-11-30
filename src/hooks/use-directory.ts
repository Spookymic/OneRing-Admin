import { queryOptions } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import type { M365User } from "@/services/graph/users";
import type { GroupType, M365Group } from "@/services/graph/groups";
import type { SubscribedSku } from "@/services/graph/licenses";

/**
 * Options React Query des listes d'annuaire partagées entre écrans : une seule clé de cache par
 * ressource (pas de faute de frappe qui casserait l'invalidation), un seul appel Graph tant que
 * les données sont fraîches. Usage : `useQuery({ ...usersQuery, enabled })`,
 * `queryClient.ensureQueryData(usersQuery)`, `invalidateQueries({ queryKey: usersQuery.queryKey })`.
 */

export type GroupWithType = M365Group & { type: GroupType };

const STALE = 5 * 60 * 1000;

export const usersQuery = queryOptions({
  queryKey: ["users"],
  queryFn: () => apiFetch<M365User[]>("/api/users"),
  staleTime: STALE,
});

export const groupsQuery = queryOptions({
  queryKey: ["groups"],
  queryFn: () => apiFetch<GroupWithType[]>("/api/groups"),
  staleTime: STALE,
});

export const skusQuery = queryOptions({
  queryKey: ["skus"],
  queryFn: () => apiFetch<SubscribedSku[]>("/api/licenses"),
  staleTime: STALE,
});
