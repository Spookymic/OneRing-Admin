import { graphRoute } from "@/lib/api-route";
import { errorMessage } from "@/lib/api-error";
import { listRiskyDetections, getEntraIdP2Status } from "@/services/graph/security";

// GET /api/security/risky-sign-ins
export const GET = graphRoute({ name: "security/risky-sign-ins" }, async ({ token }) => {
  try {
    return { supported: true, detections: await listRiskyDetections(token) };
  } catch (error) {
    // Licence Microsoft Entra ID P2 absente et/ou permission IdentityRiskEvent.Read.All
    // manquante : Graph renvoie des codes d'erreur variables selon le cas (403 le plus
    // souvent, mais pas garanti) — dégradation générique, cohérent avec les autres
    // fonctionnalités nécessitant une licence Premium (ex. utilisateurs inactifs).
    console.error("[/api/security/risky-sign-ins]", errorMessage(error));
    // Diagnostic best-effort : indique à l'écran si une licence incluant P2 est bien présente
    // sur le tenant (Organization.Read.All, déjà un scope requis — ne devrait pas échouer).
    let hasP2 = false;
    let licenses: string[] = [];
    try {
      ({ hasP2, licenses } = await getEntraIdP2Status(token));
    } catch {
      // best-effort : on affiche quand même la bannière générique
    }
    return { supported: false, detections: [], hasP2, licenses };
  }
});
