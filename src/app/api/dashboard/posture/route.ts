import { graphRoute } from "@/lib/api-route";
import { ApiError, errorMessage } from "@/lib/api-error";
import { getSecurityPosture } from "@/services/graph/security-posture";

// GET /api/dashboard/posture — accès conditionnel, confiance MFA invités, synchronisation AD. Lecture seule.
export const GET = graphRoute({ name: "dashboard/posture GET" }, async ({ token }) => {
  try {
    return await getSecurityPosture(token);
  } catch (error) {
    console.error("[/api/dashboard/posture GET]", errorMessage(error));
    throw new ApiError(500, "Erreur lors de la lecture de la posture de sécurité.");
  }
});
