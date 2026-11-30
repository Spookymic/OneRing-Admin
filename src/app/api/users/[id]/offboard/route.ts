import { z } from "zod";
import { graphRoute, idParams } from "@/lib/api-route";
import { errorMessage } from "@/lib/api-error";
import { getUser, listUserMemberOf, updateUserEnabled } from "@/services/graph/users";
import { removeGroupMember, isExchangeManagedGroup } from "@/services/graph/groups";
import { removeLicense } from "@/services/graph/licenses";
import { requireExchangeAdmin } from "@/lib/admin-guard";
import { setDistributionGroupMember } from "@/services/exchange/distribution-groups";
import { convertToSharedMailbox } from "@/services/exchange/shared-mailboxes";
import { logAudit } from "@/services/audit";

// Corps absent ou illisible = options par défaut (comme avant la refonte).
const schema = z.preprocess(
  (v) => v ?? {},
  z.object({ convertToShared: z.boolean().default(false) })
);

export const POST = graphRoute(
  { name: "users/[id]/offboard", params: idParams, body: schema },
  async ({ token, params: { id }, body: { convertToShared }, actor }) => {
    const [user, groups] = await Promise.all([getUser(token, id), listUserMemberOf(token, id)]);
    const member = user.userPrincipalName ?? user.mail ?? id;

    const needsExchange = convertToShared || groups.some((g) => isExchangeManagedGroup(g));
    if (needsExchange) await requireExchangeAdmin(token);

    const errors: string[] = [];
    let converted = false;
    let licensesRemoved = 0;
    let groupsRemoved = 0;

    // 1. Conversion en boîte partagée (avant retrait de licence)
    if (convertToShared) {
      try {
        await convertToSharedMailbox(member);
        converted = true;
      } catch (e) {
        errors.push(`Conversion en boîte partagée : ${errorMessage(e)}`);
      }
    }

    // 2. Retrait des licences
    for (const lic of user.assignedLicenses) {
      try {
        await removeLicense(token, id, lic.skuId);
        licensesRemoved++;
      } catch (e) {
        errors.push(`Licence ${lic.skuId} : ${errorMessage(e)}`);
      }
    }

    // 3. Retrait de tous les groupes (Graph ou pont selon le type)
    for (const g of groups) {
      try {
        if (isExchangeManagedGroup(g)) {
          await setDistributionGroupMember({ groupSmtp: g.mail ?? g.id, member, action: "remove" });
        } else {
          await removeGroupMember(token, g.id, id);
        }
        groupsRemoved++;
      } catch (e) {
        errors.push(`Groupe ${g.displayName} : ${errorMessage(e)}`);
      }
    }

    // 4. Désactivation du compte
    try {
      await updateUserEnabled(token, id, false);
    } catch (e) {
      errors.push(`Désactivation : ${errorMessage(e)}`);
    }

    await logAudit({
      ...actor,
      action: "USER_OFFBOARD",
      targetId: id,
      targetName: user.displayName,
      targetType: "User",
      payloadBefore: { licenses: user.assignedLicenses.length, groups: groups.length },
      payloadAfter: { converted, licensesRemoved, groupsRemoved, convertRequested: convertToShared },
    });

    return { success: true, converted, licensesRemoved, groupsRemoved, errors };
  }
);
