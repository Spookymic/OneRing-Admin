import { z } from "zod";
import { graphRoute, idParams } from "@/lib/api-route";
import { ApiError, errorMessage } from "@/lib/api-error";
import { getMailboxSettings, updateMailboxSettings } from "@/services/graph/users";
import { logAudit } from "@/services/audit";

const oooSchema = z.object({
  targetName: z.string().max(256).optional(),
  automaticRepliesSetting: z.object({
    status: z.enum(["disabled", "alwaysEnabled", "scheduledStartAndEnd"]),
    internalReplyMessage: z.string().max(10000).optional(),
    externalReplyMessage: z.string().max(10000).optional(),
    externalAudienceScope: z.enum(["none", "contactsOnly", "all"]).optional(),
    scheduledStartDateTime: z.object({ dateTime: z.string(), timeZone: z.string() }).optional(),
    scheduledEndDateTime: z.object({ dateTime: z.string(), timeZone: z.string() }).optional(),
  }),
});

export const GET = graphRoute(
  { name: "users/[id]/mailbox-settings GET", params: idParams },
  async ({ token, params: { id } }) => {
    try {
      return await getMailboxSettings(token, id);
    } catch (error) {
      const msg = errorMessage(error);
      if (msg.includes("[403]") || msg.includes("[401]") || msg.includes("MailboxNotEnabledForRESTAPI")) {
        throw new ApiError(403, "permission_denied");
      }
      // Message Graph brut renvoyé pour diagnostic
      throw error;
    }
  }
);

export const PATCH = graphRoute(
  { name: "users/[id]/mailbox-settings PATCH", params: idParams, body: oooSchema, invalidMessage: "automaticRepliesSetting invalide" },
  async ({ token, params: { id }, body: { automaticRepliesSetting, targetName }, actor }) => {
    try {
      await updateMailboxSettings(token, id, { automaticRepliesSetting });
    } catch (error) {
      const msg = errorMessage(error);
      if (msg.includes("[403]") || msg.includes("[401]")) throw new ApiError(403, "permission_denied");
      throw error;
    }

    await logAudit({
      ...actor,
      action: "OOO_UPDATE",
      targetId: id,
      targetName: targetName ?? id,
      targetType: "user",
      payloadAfter: { status: automaticRepliesSetting.status },
    });

    return { ok: true };
  }
);
