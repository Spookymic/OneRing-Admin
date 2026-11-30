import { graphRoute } from "@/lib/api-route";
import { ApiError, errorMessage, graphStatus } from "@/lib/api-error";
import { getAdminReport } from "@/services/graph/identity-reports";

// GET /api/reports/admins — comptes détenant un rôle Entra (actifs + éligibles PIM). Lecture seule.
export const GET = graphRoute({ name: "reports/admins GET" }, async ({ token }) => {
  try {
    return await getAdminReport(token);
  } catch (error) {
    if (graphStatus(error) === 403) throw new ApiError(403, "Droits insuffisants pour lire les rôles Entra.");
    console.error("[/api/reports/admins GET]", errorMessage(error));
    throw new ApiError(500, "Erreur lors de la récupération des administrateurs.");
  }
});
