import { z } from "zod";
import { graphRoute, guidParams } from "@/lib/api-route";
import { ApiError, graphStatus } from "@/lib/api-error";
import { SECRET_REMOVE_CONFIRMATION } from "@/lib/app-security";
import { logAudit } from "@/services/audit";
import { getApplicationBasic, removeApplicationSecret } from "@/services/graph/applications";

const schema = z.object({
  keyId: z.string().uuid(),
  confirmation: z.literal(SECRET_REMOVE_CONFIRMATION),
});

// DELETE /api/applications/{objectId}/secrets — supprime un secret client.
// IRRÉVERSIBLE : la valeur d'un secret ne peut pas être recréée (aucun rollback possible).
export const DELETE = graphRoute(
  {
    name: "applications/[id]/secrets",
    params: guidParams,
    body: schema,
    guard: "apps",
    invalidMessage: "Paramètres invalides ou confirmation manquante",
  },
  async ({ token, params: { id }, body: { keyId }, actor }) => {
    try {
      const app = await getApplicationBasic(token, id);
      const secret = app.passwordCredentials.find((c) => c.keyId?.toLowerCase() === keyId.toLowerCase());
      if (!secret) throw new ApiError(404, "Secret introuvable sur cette application.");
      await removeApplicationSecret(token, id, keyId);
      await logAudit({
        ...actor,
        action: "APP_SECRET_REMOVE",
        targetId: id,
        targetName: app.displayName,
        targetType: "Application",
        payloadBefore: {
          appId: app.appId,
          keyId,
          secretName: secret.displayName ?? null,
          startDateTime: secret.startDateTime ?? null,
          endDateTime: secret.endDateTime ?? null,
        },
        payloadAfter: {},
      });
      return { success: true };
    } catch (error) {
      if (graphStatus(error) === 403) throw new ApiError(403, "app_forbidden");
      throw error;
    }
  }
);
