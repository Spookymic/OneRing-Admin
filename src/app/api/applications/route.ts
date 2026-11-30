import { graphRoute } from "@/lib/api-route";
import { getCredentialUsageIndex } from "@/services/graph/applications";
import { getApplicationsReport } from "@/services/graph/app-inventory";
import { syncAndLoadAppCreators } from "@/services/app-creators";

// GET /api/applications — inventaire de sécurité des applications (lecture seule).
// Sans droit de lecture des applications → fonctionnalité indisponible (pas une erreur bloquante).
export const GET = graphRoute(
  {
    name: "applications",
    forbidden: { supported: false, usageSupported: false, apps: [], servicePrincipals: [] },
  },
  async ({ token }) => {
    const tenantId = process.env.AZURE_AD_TENANT_ID ?? "";
    const now = Date.now();
    const [usage, creators] = await Promise.all([
      getCredentialUsageIndex(token),
      syncAndLoadAppCreators(token),
    ]);
    const report = await getApplicationsReport(token, tenantId, now, usage, creators);
    return { supported: true, ...report };
  }
);
