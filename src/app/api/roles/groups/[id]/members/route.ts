import { z } from "zod";
import { graphRoute, guidParams } from "@/lib/api-route";
import { ApiError } from "@/lib/api-error";
import { ensureGlobalAdminRemains, withRoleWrite } from "@/lib/role-safety";
import { isGlobalAdminRole } from "@/lib/role-management";
import { logAudit } from "@/services/audit";
import { addGroupMember, removeGroupMember } from "@/services/graph/groups";
import { getUser } from "@/services/graph/users";
import { getRoleGroup, listGroupRoles, listRoleDefinitions } from "@/services/graph/role-management";

const schema = z.object({
  userId: z.string().uuid("Utilisateur invalide"),
  action: z.enum(["add", "remove"]),
});

// POST /api/roles/groups/{id}/members — ajoute ou retire un membre d'un groupe de rôle.
// Le groupe doit être attribuable à un rôle et porter au moins un rôle (actif ou éligible).
// Audit GROUP_MEMBER_ADD / GROUP_MEMBER_REMOVE, payload compatible avec le rollback de groupe
// (targetType "Group", addedUserId / removedUserId).
export const POST = graphRoute(
  { name: "roles/groups/[id]/members POST", params: guidParams, body: schema, guard: "roles" },
  async ({ token, params: { id }, body: { userId, action }, actor }) => {
    const [group, roles, user] = await Promise.all([
      getRoleGroup(token, id),
      listGroupRoles(token, id),
      getUser(token, userId),
    ]);
    if (!group.isAssignableToRole) throw new ApiError(409, "Ce groupe n'est pas attribuable à un rôle.");
    if (roles.length === 0) throw new ApiError(409, "Ce groupe ne porte aucun rôle Entra.");

    if (action === "remove" && roles.some((r) => r.status === "active" && isGlobalAdminRole(r.roleDefinitionId))) {
      await ensureGlobalAdminRemains(token, { kind: "removeMember", groupId: id, userId });
    }

    await withRoleWrite(() =>
      action === "add" ? addGroupMember(token, id, userId) : removeGroupMember(token, id, userId)
    );

    const names = new Map((await listRoleDefinitions(token).catch(() => [])).map((d) => [d.id, d.displayName]));
    const roleNames = [...new Set(roles.map((r) => names.get(r.roleDefinitionId) ?? r.roleDefinitionId))].join(", ");
    const userName = user.displayName || user.userPrincipalName || userId;
    const info = { roleGroup: true, roleNames };
    const log = await logAudit({
      ...actor,
      action: action === "add" ? "GROUP_MEMBER_ADD" : "GROUP_MEMBER_REMOVE",
      targetId: id,
      targetName: group.displayName,
      targetType: "Group",
      payloadBefore: action === "remove" ? { removedUserId: userId, removedUserName: userName, ...info } : {},
      payloadAfter: action === "add" ? { addedUserId: userId, addedUserName: userName, ...info } : {},
    });
    return { success: true, auditId: log.id };
  }
);
