import { graphRoute } from "@/lib/api-route";
import { ApiError, errorMessage, graphStatus } from "@/lib/api-error";
import { getMfaReport } from "@/services/graph/identity-reports";

// GET /api/reports/mfa — état MFA (méthodes enregistrées) de tous les comptes. Lecture seule.
export const GET = graphRoute({ name: "reports/mfa GET" }, async ({ token }) => {
  try {
    return await getMfaReport(token);
  } catch (error) {
    // Droits insuffisants du compte connecté : dégradation propre, l'écran explique la cause.
    // (Pas d'option `forbidden` : `generatedAt` doit être calculé à chaque appel.)
    if (graphStatus(error) === 403) {
      return {
        supported: false,
        source: null,
        reason: "Le compte connecté n'a pas le droit de lire les méthodes d'authentification ou les rapports Entra.",
        users: [],
        generatedAt: new Date().toISOString(),
      };
    }
    console.error("[/api/reports/mfa GET]", errorMessage(error));
    throw new ApiError(500, "Erreur lors de la récupération de l'état MFA.");
  }
});
