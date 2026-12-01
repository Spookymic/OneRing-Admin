import { z } from "zod";
import { graphRoute } from "@/lib/api-route";
import { ApiError } from "@/lib/api-error";
import { withRoleWrite } from "@/lib/role-safety";
import { ROLE_PRINCIPAL_TYPE_LABELS } from "@/lib/role-management";
import { logAudit } from "@/services/audit";
import {
  createRoleAssignment, getRoleDefinition, principalTypeOf, resolvePrincipals,
} from "@/services/graph/role-management";

const schema = z.object({
  principalId: z.string().uuid("Compte invalide"),
  roleDefinitionId: z.string().uuid("Rôle invalide"),
});

// POST /api/roles/assignments — attribution directe active, permanente, à l'échelle du tenant.
// Annulable (suppression de l'attribution) depuis le toast ou l'historique.
export const POST = graphRoute(
  { name: "roles/assignments POST", body: schema, guard: "roles" },
  async ({ token, body: { principalId, roleDefinitionId }, actor }) => {
    const [role, principals] = await Promise.all([
      getRoleDefinition(token, roleDefinitionId),
      resolvePrincipals(token, [principalId]),
    ]);
    const principal = principals.get(principalId);
    if (!principal) throw new ApiError(404, "Compte introuvable");
    const type = principalTypeOf(principal);
    if (type !== "user" && type !== "servicePrincipal") {
      throw new ApiError(400, "Une attribution directe vise un utilisateur ou une application.");
    }

    const { id } = await withRoleWrite(() => createRoleAssignment(token, { principalId, roleDefinitionId }));
    const principalName = principal.displayName ?? principal.userPrincipalName ?? principalId;
    const log = await logAudit({
      ...actor,
      action: "ROLE_ASSIGNMENT_ADD",
      targetId: principalId,
      targetName: principalName,
      targetType: type === "user" ? "User" : "ServicePrincipal",
      payloadBefore: {},
      payloadAfter: {
        assignmentId: id,
        roleDefinitionId: role.id,
        roleName: role.displayName,
        principalId,
        principalName,
        principalType: ROLE_PRINCIPAL_TYPE_LABELS[type],
        directoryScopeId: "/",
      },
    });
    return { success: true, assignmentId: id, auditId: log.id };
  }
);
