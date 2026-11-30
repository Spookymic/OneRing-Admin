import { z } from "zod";
import { graphRoute, idParams } from "@/lib/api-route";
import { ApiError, errorMessage } from "@/lib/api-error";
import { getUser, listUserMemberOf } from "@/services/graph/users";
import { addGroupMember, isExchangeManagedGroup } from "@/services/graph/groups";
import { setDistributionGroupMember } from "@/services/exchange/distribution-groups";
import { isExchangeAdmin } from "@/lib/admin-guard";
import { logAudit } from "@/services/audit";
import { getNonCopyableReason, type GroupCopyReport, type GroupCopyResult } from "@/lib/group-copy";

const schema = z.object({
  targetUserId: z.string().min(1),
  /** Sous-ensemble des groupes source à copier (défaut : tous). */
  groupIds: z.array(z.string().min(1)).optional(),
});

/** Graph / Exchange renvoient une erreur si l'objet est déjà membre (cas de concurrence). */
function isAlreadyMemberError(message: string): boolean {
  return /already exist|already a member|est déjà membre/i.test(message);
}

/**
 * POST /api/users/[id]/groups/copy
 * Copie les appartenances directes aux groupes de l'utilisateur [id] vers `targetUserId`.
 * Les groupes déjà attribués à la cible ne sont pas modifiés et figurent dans le rapport final.
 */
export const POST = graphRoute(
  { name: "users/[id]/groups/copy POST", params: idParams, body: schema },
  async ({ token, params: { id: sourceId }, body: { targetUserId, groupIds }, actor }) => {
    if (targetUserId === sourceId) {
      throw new ApiError(400, "La source et la cible doivent être différentes.");
    }

    const [source, target, sourceGroups, targetGroups] = await Promise.all([
      getUser(token, sourceId),
      getUser(token, targetUserId),
      listUserMemberOf(token, sourceId),
      listUserMemberOf(token, targetUserId),
    ]);

    const wanted = groupIds ? new Set(groupIds) : null;
    const toProcess = wanted ? sourceGroups.filter((g) => wanted.has(g.id)) : sourceGroups;
    const targetGroupIds = new Set(targetGroups.map((g) => g.id));
    const targetMember = target.userPrincipalName ?? target.mail ?? targetUserId;

    // Rôle Exchange vérifié une seule fois, uniquement si des listes Exchange sont à ajouter.
    const needsExchange = toProcess.some(
      (g) => !targetGroupIds.has(g.id) && !getNonCopyableReason(g) && isExchangeManagedGroup(g)
    );
    const exchangeAllowed = needsExchange ? await isExchangeAdmin(token) : false;

    const results: GroupCopyResult[] = [];

    for (const g of toProcess) {
      const base = { groupId: g.id, groupName: g.displayName };

      if (targetGroupIds.has(g.id)) {
        results.push({ ...base, status: "already" });
        continue;
      }
      const nonCopyable = getNonCopyableReason(g);
      if (nonCopyable) {
        results.push({ ...base, status: "skipped", reason: nonCopyable });
        continue;
      }

      const exchange = isExchangeManagedGroup(g);
      if (exchange && !exchangeAllowed) {
        results.push({ ...base, status: "skipped", reason: "Rôle Exchange Administrator requis (liste de distribution)" });
        continue;
      }

      try {
        if (exchange) {
          await setDistributionGroupMember({ groupSmtp: g.mail ?? g.id, member: targetMember, action: "add" });
        } else {
          await addGroupMember(token, g.id, targetUserId);
        }
      } catch (e: unknown) {
        const message = errorMessage(e);
        results.push(
          isAlreadyMemberError(message)
            ? { ...base, status: "already" }
            : { ...base, status: "error", reason: message }
        );
        continue;
      }

      results.push({ ...base, status: "added" });
      // Une entrée par ajout : annulable individuellement depuis le journal d'audit.
      await logAudit({
        ...actor,
        action: exchange ? "DL_MEMBER_ADD" : "GROUP_MEMBER_ADD",
        targetId: targetUserId,
        targetName: target.displayName,
        targetType: "User",
        payloadBefore: {},
        payloadAfter: {
          groupId: g.id,
          groupName: g.displayName,
          role: "member",
          copiedFromId: sourceId,
          copiedFromName: source.displayName,
        },
      });
    }

    const count = (s: GroupCopyResult["status"]) => results.filter((r) => r.status === s).length;
    await logAudit({
      ...actor,
      action: "USER_GROUPS_COPY",
      targetId: targetUserId,
      targetName: target.displayName,
      targetType: "User",
      payloadBefore: { sourceId, sourceName: source.displayName },
      payloadAfter: {
        added: count("added"),
        already: count("already"),
        skipped: count("skipped"),
        errors: count("error"),
        addedGroups: results.filter((r) => r.status === "added").map((r) => r.groupName),
      },
    });

    const report: GroupCopyReport = {
      sourceId,
      sourceName: source.displayName,
      targetId: targetUserId,
      targetName: target.displayName,
      results,
    };
    return report;
  }
);
