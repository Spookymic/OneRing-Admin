import { z } from "zod";
import { graphRoute, idParams } from "@/lib/api-route";
import { ApiError, errorMessage } from "@/lib/api-error";
import { requireExchangeAdmin } from "@/lib/admin-guard";
import { listGroupMembers, addGroupMember, removeGroupMember, getGroupBasic, isExchangeManagedGroup } from "@/services/graph/groups";
import { getUser } from "@/services/graph/users";
import { logAudit } from "@/services/audit";
import { setDistributionGroupMember } from "@/services/exchange/distribution-groups";

export const GET = graphRoute(
  { name: "groups/[id]/members GET", params: idParams },
  ({ token, params: { id } }) => listGroupMembers(token, id)
);

const schema = z.object({
  userId: z.string().min(1),
  action: z.enum(["add", "remove"]),
});

/** Groupe géré par Exchange (on-premise, synchronisé…) : modification impossible ici → 422 `exchange_managed`. */
const EXCHANGE_MANAGED = /on-premise|hosted on|inactive|MailboxNotEnabled/;

export const POST = graphRoute(
  { name: "groups/[id]/members POST", params: idParams, body: schema },
  async ({ token, params: { id }, body: { userId, action }, actor }) => {
    try {
      const [group, user] = await Promise.all([getGroupBasic(token, id), getUser(token, userId)]);

      // Listes de distribution / groupes mail-enabled : Graph ne gère pas les membres → pont Exchange.
      if (isExchangeManagedGroup(group)) {
        // Canal app-only : on réimpose les droits du compte connecté (cf. ADR-001 §4)
        await requireExchangeAdmin(token);
        const groupSmtp = group.mail ?? id;
        const member = user.userPrincipalName ?? user.mail ?? userId;
        await setDistributionGroupMember({ groupSmtp, member, action });
        await logAudit({
          ...actor,
          action: action === "add" ? "DL_MEMBER_ADD" : "DL_MEMBER_REMOVE",
          targetId: id,
          targetName: group.displayName,
          targetType: "Group",
          payloadBefore: action === "remove" ? { removedMember: member, removedUserName: user.displayName } : {},
          payloadAfter: action === "add" ? { addedMember: member, addedUserName: user.displayName } : {},
        });
        return { success: true };
      }

      if (action === "add") {
        await addGroupMember(token, id, userId);
        await logAudit({
          ...actor,
          action: "GROUP_MEMBER_ADD",
          targetId: id,
          targetName: group.displayName,
          targetType: "Group",
          payloadBefore: {},
          payloadAfter: { addedUserId: userId, addedUserName: user.displayName },
        });
      } else {
        await removeGroupMember(token, id, userId);
        await logAudit({
          ...actor,
          action: "GROUP_MEMBER_REMOVE",
          targetId: id,
          targetName: group.displayName,
          targetType: "Group",
          payloadBefore: { removedUserId: userId, removedUserName: user.displayName },
          payloadAfter: {},
        });
      }
      return { success: true };
    } catch (error) {
      if (!(error instanceof ApiError) && EXCHANGE_MANAGED.test(errorMessage(error))) {
        console.error("[/api/groups/[id]/members POST]", errorMessage(error).slice(0, 300));
        throw new ApiError(422, "exchange_managed");
      }
      throw error;
    }
  }
);
