import { z } from "zod";
import { graphRoute } from "@/lib/api-route";
import { ApiError, errorMessage } from "@/lib/api-error";
import { assignLicense, removeLicense } from "@/services/graph/licenses";
import { getUser } from "@/services/graph/users";
import { logAudit } from "@/services/audit";

/** Paramètre `[userId]` : identifiant d'objet d'annuaire (GUID) ou UPN. */
const paramsSchema = z.object({ userId: z.string().min(1).max(320) });

const schema = z.object({
  skuId: z.string().uuid(),
  action: z.enum(["assign", "remove"]),
  skuName: z.string().optional(),
});

const ADMIN_PROTECTED =
  "Opération refusée par Microsoft Entra pour ce compte (403). Il détient probablement un rôle d'administrateur : seul un Administrateur général peut modifier ses licences (protection des comptes admin). Retirez son rôle admin ou utilisez un compte Administrateur général.";

export const POST = graphRoute(
  { name: "licenses/[userId]", params: paramsSchema, body: schema },
  async ({ token, params: { userId }, body: { skuId, action, skuName }, actor }) => {
    try {
      const user = await getUser(token, userId);
      if (action === "assign") {
        await assignLicense(token, userId, skuId);
        await logAudit({
          ...actor,
          action: "LICENSE_ASSIGN",
          targetId: userId,
          targetName: user.displayName,
          targetType: "User",
          payloadBefore: { assignedLicenses: user.assignedLicenses },
          payloadAfter: { addedSkuId: skuId, skuName },
        });
      } else {
        await removeLicense(token, userId, skuId);
        await logAudit({
          ...actor,
          action: "LICENSE_REMOVE",
          targetId: userId,
          targetName: user.displayName,
          targetType: "User",
          payloadBefore: { removedSkuId: skuId, skuName },
          payloadAfter: { assignedLicenses: user.assignedLicenses },
        });
      }
      return { success: true };
    } catch (error) {
      if (errorMessage(error).includes("[403]")) {
        console.error("[/api/licenses/[userId]]", errorMessage(error).slice(0, 300));
        throw new ApiError(403, ADMIN_PROTECTED);
      }
      throw error;
    }
  }
);
