import { z } from "zod";
import { graphRoute } from "@/lib/api-route";
import { ApiError, graphStatus } from "@/lib/api-error";
import { ensureGlobalAdminRemains, withRoleWrite } from "@/lib/role-safety";
import { ROLE_PRINCIPAL_TYPE_LABELS, isGlobalAdminRole } from "@/lib/role-management";
import { logAudit } from "@/services/audit";
import {
  deleteRoleAssignment, getActiveAssignment, getRoleDefinition, principalTypeOf,
} from "@/services/graph/role-management";

/** Id d'une attribution unifiée (base64url, pas un GUID). */
const params = z.object({ id: z.string().min(1).max(200).regex(/^[\w-]+$/, "Attribution invalide") });

// DELETE /api/roles/assignments/{id} — retire une attribution directe active.
// Refusé pour un groupe de rôle (gérer ses membres) et pour la dernière attribution active
// « Administrateur général ». Annulable (recréation) depuis le toast ou l'historique.
export const DELETE = graphRoute(
  { name: "roles/assignments/[id] DELETE", params, guard: "roles" },
  async ({ token, params: { id }, actor }) => {
    const assignment = await getActiveAssignment(token, id).catch((error: unknown) => {
      if (graphStatus(error) === 404) throw new ApiError(404, "Attribution introuvable (déjà retirée ?)");
      throw error;
    });
    const type = assignment.principal ? principalTypeOf(assignment.principal) : "other";
    if (type === "group") {
      throw new ApiError(409, "Attribution à un groupe de rôle : gérez plutôt les membres du groupe.");
    }
    const roleDefinitionId = assignment.roleDefinitionId.toLowerCase();
    if (isGlobalAdminRole(roleDefinitionId)) {
      await ensureGlobalAdminRemains(token, { kind: "removeAssignment", assignmentId: id });
    }
    const role = await getRoleDefinition(token, roleDefinitionId).catch(() => null);

    await withRoleWrite(() => deleteRoleAssignment(token, id));
    const principalName =
      assignment.principal?.displayName ?? assignment.principal?.userPrincipalName ?? assignment.principalId;
    const log = await logAudit({
      ...actor,
      action: "ROLE_ASSIGNMENT_REMOVE",
      targetId: assignment.principalId,
      targetName: principalName,
      targetType: type === "user" ? "User" : type === "servicePrincipal" ? "ServicePrincipal" : "DirectoryObject",
      payloadBefore: {
        assignmentId: id,
        roleDefinitionId,
        roleName: role?.displayName ?? roleDefinitionId,
        principalId: assignment.principalId,
        principalName,
        principalType: ROLE_PRINCIPAL_TYPE_LABELS[type],
        directoryScopeId: assignment.directoryScopeId ?? "/",
      },
      payloadAfter: {},
    });
    return { success: true, auditId: log.id };
  }
);
