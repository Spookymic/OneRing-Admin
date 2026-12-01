import { graphRoute, idParams } from "@/lib/api-route";
import { ApiError } from "@/lib/api-error";
import { getAuditLog, logAudit, type AuditAction } from "@/services/audit";
import {
  getGroupBasic,
  addGroupMember,
  removeGroupMember,
  addGroupOwner,
  removeGroupOwner,
} from "@/services/graph/groups";
import { getUser, updateUserEnabled } from "@/services/graph/users";
import { assignLicense, removeLicense } from "@/services/graph/licenses";
import { requireAppAdmin, requireExchangeAdmin, requireIntuneAdmin, requireRoleAdmin } from "@/lib/admin-guard";
import { ensureGlobalAdminRemains, withRoleWrite } from "@/lib/role-safety";
import { isGlobalAdminRole } from "@/lib/role-management";
import { createRoleAssignment, deleteRoleAssignment } from "@/services/graph/role-management";
import { decideElevationRequest } from "@/services/graph/elevations";
import { addApplicationOwner, removeApplicationOwner } from "@/services/graph/applications";
import {
  setDistributionGroupMember,
  setDistributionGroupOwner,
} from "@/services/exchange/distribution-groups";
import { setMailboxPermission, type DelegationType } from "@/services/exchange/shared-mailboxes";

export const ROLLBACKABLE: AuditAction[] = [
  "LICENSE_ASSIGN", "LICENSE_REMOVE",
  "GROUP_MEMBER_ADD", "GROUP_MEMBER_REMOVE",
  "GROUP_OWNER_ADD", "GROUP_OWNER_REMOVE",
  "DL_MEMBER_ADD", "DL_MEMBER_REMOVE",
  "DL_OWNER_ADD", "DL_OWNER_REMOVE",
  "MAILBOX_PERMISSION_ADD", "MAILBOX_PERMISSION_REMOVE",
  "ACCOUNT_DISABLE", "ACCOUNT_ENABLE",
  "APP_OWNER_ADD", "APP_OWNER_REMOVE",
  "EPM_ELEVATION_APPROVE",
  "ROLE_ASSIGNMENT_ADD", "ROLE_ASSIGNMENT_REMOVE",
];

/** Payload JSON d'une entrée d'audit (forme libre selon l'action). */
type Payload = Record<string, unknown>;

const asPayload = (value: unknown): Payload =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Payload) : {};

/** Champ texte d'un payload d'audit (undefined si absent ou non textuel). */
const str = (payload: Payload, key: string): string | undefined => {
  const value = payload[key];
  return typeof value === "string" ? value : undefined;
};

const DELEGATION_TYPES: readonly string[] = ["fullAccess", "sendAs", "sendOnBehalf"] satisfies DelegationType[];
const isDelegationType = (value: string | undefined): value is DelegationType =>
  value !== undefined && DELEGATION_TYPES.includes(value);

/** Refus d'une entrée dont le payload ne permet pas l'annulation. */
const insufficient = () => new ApiError(422, "Données insuffisantes");

export const POST = graphRoute(
  { name: "audit/[id]/rollback", params: idParams },
  async ({ token, params: { id }, actor }) => {
    const log = await getAuditLog(id);
    if (!log) throw new ApiError(404, "Entrée introuvable");

    const action = log.action as AuditAction;
    const before = asPayload(log.payloadBefore);
    const after = asPayload(log.payloadAfter);
    const onGroup = log.targetType === "Group"; // sinon "User" / "Mailbox"

    // Résout (groupId, userId) selon la forme du payload (route groupe vs route utilisateur)
    const graphGroupTarget = () =>
      onGroup
        ? { groupId: log.targetId, userId: str(after, "addedUserId") ?? str(before, "removedUserId") }
        : { groupId: str(after, "groupId") ?? str(before, "groupId"), userId: log.targetId };

    let inverse: AuditAction;
    let summary: string;

    switch (action) {
      case "LICENSE_ASSIGN": {
        const skuId = str(after, "addedSkuId");
        if (!skuId) throw insufficient();
        const skuName = str(after, "skuName");
        await removeLicense(token, log.targetId, skuId);
        inverse = "LICENSE_REMOVE";
        summary = `Licence « ${skuName ?? skuId} » retirée (rollback)`;
        await logAudit({
          ...actor, action: inverse,
          targetId: log.targetId, targetName: log.targetName, targetType: "User",
          payloadBefore: { removedSkuId: skuId, skuName, rollbackOf: id }, payloadAfter: {},
        });
        break;
      }

      case "LICENSE_REMOVE": {
        const skuId = str(before, "removedSkuId");
        if (!skuId) throw insufficient();
        const skuName = str(before, "skuName");
        await assignLicense(token, log.targetId, skuId);
        inverse = "LICENSE_ASSIGN";
        summary = `Licence « ${skuName ?? skuId} » réassignée (rollback)`;
        await logAudit({
          ...actor, action: inverse,
          targetId: log.targetId, targetName: log.targetName, targetType: "User",
          payloadBefore: {}, payloadAfter: { addedSkuId: skuId, skuName, rollbackOf: id },
        });
        break;
      }

      case "ACCOUNT_DISABLE":
      case "ACCOUNT_ENABLE": {
        const enable = action === "ACCOUNT_DISABLE";
        await updateUserEnabled(token, log.targetId, enable);
        inverse = enable ? "ACCOUNT_ENABLE" : "ACCOUNT_DISABLE";
        summary = `Compte ${enable ? "réactivé" : "désactivé"} (rollback)`;
        await logAudit({
          ...actor, action: inverse,
          targetId: log.targetId, targetName: log.targetName, targetType: "User",
          payloadBefore: {}, payloadAfter: { rollbackOf: id },
        });
        break;
      }

      case "GROUP_MEMBER_ADD":
      case "GROUP_MEMBER_REMOVE":
      case "GROUP_OWNER_ADD":
      case "GROUP_OWNER_REMOVE": {
        const { groupId, userId } = graphGroupTarget();
        if (!groupId || !userId) throw insufficient();
        const isOwner = action.includes("OWNER");
        const wasAdd = action.includes("ADD");
        if (isOwner) {
          if (wasAdd) await removeGroupOwner(token, groupId, userId);
          else await addGroupOwner(token, groupId, userId);
        } else {
          if (wasAdd) await removeGroupMember(token, groupId, userId);
          else await addGroupMember(token, groupId, userId);
        }
        inverse = `GROUP_${isOwner ? "OWNER" : "MEMBER"}_${wasAdd ? "REMOVE" : "ADD"}` as AuditAction;
        summary = "Appartenance/propriété de groupe annulée (rollback)";
        await logAudit({
          ...actor, action: inverse,
          targetId: groupId, targetName: log.targetName, targetType: "Group",
          payloadBefore: wasAdd ? { removedUserId: userId, rollbackOf: id } : {},
          payloadAfter: wasAdd ? {} : { addedUserId: userId, rollbackOf: id },
        });
        break;
      }

      case "DL_MEMBER_ADD":
      case "DL_MEMBER_REMOVE":
      case "DL_OWNER_ADD":
      case "DL_OWNER_REMOVE": {
        await requireExchangeAdmin(token);
        const isOwner = action.includes("OWNER");
        const wasAdd = action.includes("ADD");
        // Résout le groupe (smtp) et le membre selon la forme du payload
        const groupId = onGroup ? log.targetId : (str(after, "groupId") ?? str(before, "groupId"));
        if (!groupId) throw insufficient();
        const group = await getGroupBasic(token, groupId);
        const groupSmtp = group.mail ?? groupId;
        let member: string | undefined;
        if (onGroup) {
          member = str(after, "addedMember") ?? str(before, "removedMember");
        } else {
          const u = await getUser(token, log.targetId);
          member = u.userPrincipalName ?? u.mail ?? log.targetId;
        }
        if (!member) throw insufficient();
        const act = wasAdd ? "remove" : "add";
        if (isOwner) await setDistributionGroupOwner({ groupSmtp, member, action: act });
        else await setDistributionGroupMember({ groupSmtp, member, action: act });
        inverse = `DL_${isOwner ? "OWNER" : "MEMBER"}_${wasAdd ? "REMOVE" : "ADD"}` as AuditAction;
        summary = "Appartenance/propriété de liste de distribution annulée (rollback)";
        await logAudit({
          ...actor, action: inverse,
          targetId: group.id, targetName: log.targetName, targetType: "Group",
          payloadBefore: wasAdd ? { removedMember: member, rollbackOf: id } : {},
          payloadAfter: wasAdd ? {} : { addedMember: member, rollbackOf: id },
        });
        break;
      }

      case "MAILBOX_PERMISSION_ADD":
      case "MAILBOX_PERMISSION_REMOVE": {
        await requireExchangeAdmin(token);
        const wasAdd = action.endsWith("ADD");
        const payload = wasAdd ? after : before;
        const member = str(payload, "member");
        const type = str(payload, "type");
        if (!member || !isDelegationType(type)) throw insufficient();
        await setMailboxPermission({ mailbox: log.targetId, member, type, action: wasAdd ? "remove" : "add" });
        inverse = wasAdd ? "MAILBOX_PERMISSION_REMOVE" : "MAILBOX_PERMISSION_ADD";
        summary = "Délégation annulée (rollback)";
        await logAudit({
          ...actor, action: inverse,
          targetId: log.targetId, targetName: log.targetName, targetType: "Mailbox",
          payloadBefore: wasAdd ? { member, type, rollbackOf: id } : {},
          payloadAfter: wasAdd ? {} : { member, type, rollbackOf: id },
        });
        break;
      }

      case "APP_OWNER_ADD":
      case "APP_OWNER_REMOVE": {
        await requireAppAdmin(token);
        const wasAdd = action === "APP_OWNER_ADD";
        const payload = wasAdd ? after : before;
        const ownerId = str(payload, "userId");
        if (!ownerId) throw insufficient();
        if (wasAdd) await removeApplicationOwner(token, log.targetId, ownerId);
        else await addApplicationOwner(token, log.targetId, ownerId);
        inverse = wasAdd ? "APP_OWNER_REMOVE" : "APP_OWNER_ADD";
        summary = `Propriétaire « ${str(payload, "userName") ?? ownerId} » ${wasAdd ? "retiré" : "rétabli"} (rollback)`;
        await logAudit({
          ...actor, action: inverse,
          targetId: log.targetId, targetName: log.targetName, targetType: "Application",
          payloadBefore: wasAdd ? { ...payload, rollbackOf: id } : {},
          payloadAfter: wasAdd ? {} : { ...payload, rollbackOf: id },
        });
        break;
      }

      case "EPM_ELEVATION_APPROVE": {
        await requireIntuneAdmin(token);
        const reviewerJustification = `Révocation de l'approbation (annulation depuis OneRing par ${actor.userUpn})`;
        await decideElevationRequest(token, log.targetId, "revoke", reviewerJustification);
        inverse = "EPM_ELEVATION_REVOKE";
        summary = `Élévation « ${log.targetName} » révoquée (rollback)`;
        await logAudit({
          ...actor, action: inverse,
          targetId: log.targetId, targetName: log.targetName, targetType: log.targetType,
          payloadBefore: { ...after, rollbackOf: id },
          payloadAfter: { reviewerJustification },
        });
        break;
      }

      case "ROLE_ASSIGNMENT_ADD": {
        await requireRoleAdmin(token);
        const assignmentId = str(after, "assignmentId");
        const roleDefinitionId = str(after, "roleDefinitionId");
        if (!assignmentId || !roleDefinitionId) throw insufficient();
        if (isGlobalAdminRole(roleDefinitionId)) {
          await ensureGlobalAdminRemains(token, { kind: "removeAssignment", assignmentId });
        }
        await withRoleWrite(() => deleteRoleAssignment(token, assignmentId));
        inverse = "ROLE_ASSIGNMENT_REMOVE";
        summary = `Rôle « ${str(after, "roleName") ?? roleDefinitionId} » retiré (rollback)`;
        await logAudit({
          ...actor, action: inverse,
          targetId: log.targetId, targetName: log.targetName, targetType: log.targetType,
          payloadBefore: { ...after, rollbackOf: id }, payloadAfter: {},
        });
        break;
      }

      case "ROLE_ASSIGNMENT_REMOVE": {
        await requireRoleAdmin(token);
        const principalId = str(before, "principalId") ?? log.targetId;
        const roleDefinitionId = str(before, "roleDefinitionId");
        if (!roleDefinitionId) throw insufficient();
        const directoryScopeId = str(before, "directoryScopeId") ?? "/";
        const created = await withRoleWrite(() =>
          createRoleAssignment(token, { principalId, roleDefinitionId, directoryScopeId })
        );
        inverse = "ROLE_ASSIGNMENT_ADD";
        summary = `Rôle « ${str(before, "roleName") ?? roleDefinitionId} » réattribué (rollback)`;
        await logAudit({
          ...actor, action: inverse,
          targetId: log.targetId, targetName: log.targetName, targetType: log.targetType,
          payloadBefore: {},
          payloadAfter: { ...before, assignmentId: created.id, rollbackOf: id },
        });
        break;
      }

      default:
        throw new ApiError(422, "Action non annulable");
    }

    return { success: true, summary };
  }
);
