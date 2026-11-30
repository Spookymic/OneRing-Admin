import { NextResponse } from "next/server";
import { z } from "zod";
import { graphRoute, idParams } from "@/lib/api-route";
import { errorMessage } from "@/lib/api-error";
import { setTeamsStatusMessage } from "@/services/graph/users";
import { logAudit } from "@/services/audit";

const teamsSchema = z.object({
  message: z.string().max(280),
  targetName: z.string().max(256).optional(),
});

export const POST = graphRoute(
  { name: "users/[id]/teams-presence POST", params: idParams, body: teamsSchema, invalidMessage: "message (≤ 280 caractères) requis" },
  async ({ token, params: { id }, body: { message, targetName }, actor }) => {
    try {
      await setTeamsStatusMessage(token, id, message);

      await logAudit({
        ...actor,
        action: "TEAMS_STATUS_UPDATE",
        targetId: id,
        targetName: targetName ?? id,
        targetType: "user",
        payloadAfter: { message },
      });

      return { ok: true };
    } catch (error) {
      const msg = errorMessage(error);
      if (msg.includes("403") || msg.includes("Forbidden") || msg.includes("Presence")) {
        return NextResponse.json(
          { error: "permission_denied", message: "Définir le statut Teams d'un autre utilisateur n'est pas supporté par Microsoft Graph avec une permission déléguée (aucune permission « Presence » applicable à un tiers)." },
          { status: 403 }
        );
      }
      throw error;
    }
  }
);
