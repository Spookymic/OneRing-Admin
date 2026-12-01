import { queryOptions } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import type { RolesResponse } from "@/lib/role-management";

/** Attributions de rôles Entra (écran Rôles). */
export const rolesQuery = queryOptions({
  queryKey: ["roles"],
  queryFn: () => apiFetch<RolesResponse>("/api/roles"),
  staleTime: 60_000,
});
