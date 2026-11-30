import { z } from "zod";
import { graphRoute, idParams } from "@/lib/api-route";
import { listUserMemberOf } from "@/services/graph/users";
import { addGroupMember, removeGroupMember, addGroupOwner, removeGroupOwner, getGroupBasic, isExchangeManagedGroup } from "@/services/graph/groups";
import { getUser } from "@/services/graph/users";
import { logAudit } from "@/services/audit";
import { requireExchangeAdmin } from "@/lib/admin-guard";
import { setDistributionGroupMember, setDistributionGroupOwner } from "@/services/exchange/distribution-groups";

export const GET = graphRoute(
  { name: "users/[id]/groups GET", params: idParams },
  ({ token, params: { id } }) => listUserMemberOf(token, id)
);

const schema = z.object({
  groupId: z.string().min(1),
  action: z.enum(["add", "remove"]),
  role: z.enum(["member", "owner"]).default("member"),
});

export const POST = graphRoute(
  { name: "users/[id]/groups POST", params: idParams, body: schema },
  async ({ token, params: { id }, body: { groupId, action, role }, actor }) => {
    const [group, user] = await Promise.all([
      getGroupBasic(token, groupId),
      getUser(token, id),
    ]);

    // Listes de distribution / groupes mail-enabled : membres via pont Exchange (pas Graph).
    if (isExchangeManagedGroup(group)) {
      await requireExchangeAdmin(token);
      const groupSmtp = group.mail ?? groupId;
      const member = user.userPrincipalName ?? user.mail ?? id;
      if (role === "owner") {
        await setDistributionGroupOwner({ groupSmtp, member, action });
      } else {
        await setDistributionGroupMember({ groupSmtp, member, action });
      }
      await logAudit({
        ...actor,
        action:
          role === "owner"
            ? action === "add" ? "DL_OWNER_ADD" : "DL_OWNER_REMOVE"
            : action === "add" ? "DL_MEMBER_ADD" : "DL_MEMBER_REMOVE",
        targetId: id,
        targetName: user.displayName,
        targetType: "User",
        payloadBefore: action === "remove" ? { groupId, groupName: group.displayName, role } : {},
        payloadAfter: action === "add" ? { groupId, groupName: group.displayName, role } : {},
      });
      return { success: true };
    }

    if (action === "add") {
      if (role === "owner") {
        await addGroupOwner(token, groupId, id);
      } else {
        await addGroupMember(token, groupId, id);
      }
      await logAudit({
        ...actor,
        action: role === "owner" ? "GROUP_OWNER_ADD" : "GROUP_MEMBER_ADD",
        targetId: id,
        targetName: user.displayName,
        targetType: "User",
        payloadBefore: {},
        payloadAfter: { groupId, groupName: group.displayName, role },
      });
    } else {
      if (role === "owner") {
        await removeGroupOwner(token, groupId, id);
      } else {
        await removeGroupMember(token, groupId, id);
      }
      await logAudit({
        ...actor,
        action: role === "owner" ? "GROUP_OWNER_REMOVE" : "GROUP_MEMBER_REMOVE",
        targetId: id,
        targetName: user.displayName,
        targetType: "User",
        payloadBefore: { groupId, groupName: group.displayName, role },
        payloadAfter: {},
      });
    }

    return { success: true };
  }
);
