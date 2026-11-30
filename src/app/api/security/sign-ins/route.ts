import { graphRoute } from "@/lib/api-route";
import { ApiError, errorMessage, graphStatus } from "@/lib/api-error";
import { listTenantSignIns, computeSignInStats } from "@/services/graph/signins";

// GET /api/security/sign-ins?hours=24|168
export const GET = graphRoute({ name: "security/sign-ins" }, async ({ req, token }) => {
  // Valeur absente ou non numérique → 24 h (pas de 400, comportement historique).
  const hours = Number(req.nextUrl.searchParams.get("hours")) || 24;
  try {
    const { signIns, truncated } = await listTenantSignIns(token, hours);
    const stats = computeSignInStats(signIns, hours);
    return {
      supported: true,
      hours,
      examined: signIns.length,
      truncated,
      stats,
      recent: signIns.slice(0, 100),
    };
  } catch (error) {
    // Permission AuditLog.Read.All manquante ou consentement admin non accordé
    // (pas d'option `forbidden` : la réponse reprend `hours`).
    if (graphStatus(error) === 403) {
      return { supported: false, hours, examined: 0, truncated: false, stats: null, recent: [] };
    }
    console.error("[/api/security/sign-ins]", errorMessage(error));
    throw new ApiError(500, "Erreur lors de la lecture des journaux de connexion.");
  }
});
