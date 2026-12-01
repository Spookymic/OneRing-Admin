import { graphRoute } from "@/lib/api-route";
import { isRoleAdmin } from "@/lib/admin-guard";
import type { RolesResponse } from "@/lib/role-management";
import { getMyId, getRoleAssignmentsOverview } from "@/services/graph/role-management";

// GET /api/roles — définitions, attributions actives et éligibles (PIM, best-effort), membres des
// groupes de rôle, et droits de gestion du compte connecté.
export const GET = graphRoute({ name: "roles GET" }, async ({ token }): Promise<RolesResponse> => {
  const [overview, canManage, currentUserId] = await Promise.all([
    getRoleAssignmentsOverview(token),
    isRoleAdmin(token),
    getMyId(token),
  ]);
  return { ...overview, canManage, currentUserId, generatedAt: new Date().toISOString() };
});
