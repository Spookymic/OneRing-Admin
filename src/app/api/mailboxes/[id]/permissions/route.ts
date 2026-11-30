import { z } from "zod";
import { graphRoute, idParams } from "@/lib/api-route";
import { listMailboxPermissions, setMailboxPermission, type MailboxDelegate } from "@/services/exchange/shared-mailboxes";
import { getDeletedUserSidMap, type DeletedAccount } from "@/services/graph/directory";
import { isOrphanSid } from "@/lib/orphan";
import { logAudit } from "@/services/audit";

/** Marque les délégués orphelins (SID non résolu) et tente de retrouver le compte supprimé. */
function markOrphans(list: MailboxDelegate[], deleted: Map<string, DeletedAccount>): MailboxDelegate[] {
  return list.map((d) => {
    const val = d.mail || d.displayName;
    if (!d.id && isOrphanSid(val)) {
      const rec = deleted.get(val.toLowerCase());
      return { ...d, orphan: true, deletedName: rec?.displayName ?? null, deletedDate: rec?.deletedDateTime ?? null };
    }
    return d;
  });
}

// [id] = adresse SMTP de la boîte (encodée côté client)

export const GET = graphRoute(
  { name: "mailboxes/[id]/permissions GET", params: idParams },
  async ({ token, params: { id } }) => {
    const [permissions, deleted] = await Promise.all([
      listMailboxPermissions(id),
      getDeletedUserSidMap(token),
    ]);
    return {
      fullAccess: markOrphans(permissions.fullAccess, deleted),
      sendAs: markOrphans(permissions.sendAs, deleted),
      sendOnBehalf: markOrphans(permissions.sendOnBehalf, deleted),
    };
  }
);

const schema = z.object({
  member: z.string().min(1),
  type: z.enum(["fullAccess", "sendAs", "sendOnBehalf"]),
  action: z.enum(["add", "remove"]),
});

export const POST = graphRoute(
  { name: "mailboxes/[id]/permissions POST", params: idParams, body: schema, guard: "exchange" },
  async ({ params: { id }, body: { member, type, action }, actor }) => {
    await setMailboxPermission({ mailbox: id, member, type, action });
    await logAudit({
      ...actor,
      action: action === "add" ? "MAILBOX_PERMISSION_ADD" : "MAILBOX_PERMISSION_REMOVE",
      targetId: id,
      targetName: id,
      targetType: "Mailbox",
      payloadBefore: action === "remove" ? { member, type } : {},
      payloadAfter: action === "add" ? { member, type } : {},
    });
    return { success: true };
  }
);
