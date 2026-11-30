import { z } from "zod";
import { graphRoute, guidParams } from "@/lib/api-route";
import { ApiError, graphStatus } from "@/lib/api-error";
import { logAudit } from "@/services/audit";
import { addApplicationOwner, getApplicationBasic, removeApplicationOwner } from "@/services/graph/applications";
import { getUser } from "@/services/graph/users";

const schema = z.object({
  userId: z.string().uuid(),
  action: z.enum(["add", "remove"]),
});

// POST /api/applications/{objectId}/owners — ajoute ou retire un propriétaire (annulable via l'historique).
export const POST = graphRoute(
  { name: "applications/[id]/owners", params: guidParams, body: schema, guard: "apps" },
  async ({ token, params: { id }, body: { userId, action }, actor }) => {
    const [app, user] = await Promise.all([getApplicationBasic(token, id), getUser(token, userId)]);
    try {
      if (action === "add") await addApplicationOwner(token, id, userId);
      else await removeApplicationOwner(token, id, userId);
    } catch (error) {
      if (graphStatus(error) === 403) throw new ApiError(403, "app_forbidden");
      if (graphStatus(error) === 400 && /already exist/i.test(String(error))) {
        throw new ApiError(409, "Cet utilisateur est déjà propriétaire de l'application.");
      }
      throw error;
    }
    const owner = { userId, userName: user.displayName, userPrincipalName: user.userPrincipalName, appId: app.appId };
    await logAudit({
      ...actor,
      action: action === "add" ? "APP_OWNER_ADD" : "APP_OWNER_REMOVE",
      targetId: id,
      targetName: app.displayName,
      targetType: "Application",
      payloadBefore: action === "remove" ? owner : {},
      payloadAfter: action === "add" ? owner : {},
    });
    return { success: true };
  }
);
