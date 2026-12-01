/**
 * Contrôles serveur des écritures de rôles Entra (routes /api/roles et rollback).
 */
import { ApiError, graphStatus } from "@/lib/api-error";
import { GLOBAL_ADMIN_TEMPLATE_ID } from "@/lib/identity-reports";
import { ROLE_WRITE_FORBIDDEN_MESSAGE, checkGlobalAdminRemoval, type RoleChange } from "@/lib/role-management";
import { listActiveRoleRows } from "@/services/graph/role-management";

/**
 * Refuse (409) un retrait qui laisserait le tenant sans attribution active « Administrateur
 * général » détenue par un compte activé. Données relues dans Graph au moment de l'opération.
 */
export async function ensureGlobalAdminRemains(accessToken: string, change: RoleChange): Promise<void> {
  const rows = await listActiveRoleRows(accessToken, GLOBAL_ADMIN_TEMPLATE_ID);
  const refusal = checkGlobalAdminRemoval(rows, change);
  if (refusal) throw new ApiError(409, refusal);
}

/** Exécute une écriture de rôle en traduisant un 403 Graph en message explicite (permission). */
export async function withRoleWrite<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (graphStatus(error) === 403) throw new ApiError(403, ROLE_WRITE_FORBIDDEN_MESSAGE);
    throw error;
  }
}
