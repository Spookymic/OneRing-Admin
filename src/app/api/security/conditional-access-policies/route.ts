import { graphRoute } from "@/lib/api-route";
import { ApiError, errorMessage, graphStatus } from "@/lib/api-error";
import { listConditionalAccessPolicies } from "@/services/graph/security";

// GET /api/security/conditional-access-policies
// Permission Policy.Read.All manquante ou consentement admin non accordé (403) → { supported: false }.
export const GET = graphRoute(
  { name: "security/conditional-access-policies", forbidden: { supported: false, policies: [] } },
  async ({ token }) => {
    try {
      return { supported: true, policies: await listConditionalAccessPolicies(token) };
    } catch (error) {
      if (graphStatus(error) === 403) throw error;
      console.error("[/api/security/conditional-access-policies]", errorMessage(error));
      throw new ApiError(500, "Erreur lors de la lecture des politiques d'accès conditionnel.");
    }
  }
);
