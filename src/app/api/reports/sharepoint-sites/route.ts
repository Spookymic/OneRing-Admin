import { graphRoute } from "@/lib/api-route";
import { ApiError, errorMessage, graphStatus } from "@/lib/api-error";
import { getSharePointSites } from "@/services/graph/reports";
import { getSpoSiteSettings, type SpoSiteSettings } from "@/services/sharepoint/site-settings";

const normUrl = (u: string | null | undefined) => (u ?? "").toLowerCase().replace(/\/+$/, "");

// GET /api/reports/sharepoint-sites — détail des sites (volumes + activité + paramètres SPO)
// Droits insuffisants (403) → { supported: false } (dégradation propre).
export const GET = graphRoute(
  { name: "reports/sharepoint-sites GET", forbidden: { supported: false, sites: [] } },
  async ({ token }) => {
    try {
      const sites = await getSharePointSites(token);

      // Paramètres SharePoint (PnP app-only via le pont) — best-effort : si indisponible, settings = null.
      let settingsByUrl = new Map<string, SpoSiteSettings>();
      try {
        const settings = await getSpoSiteSettings();
        settingsByUrl = new Map(settings.map((s) => [normUrl(s.url), s]));
      } catch (e) {
        console.error("[/api/reports/sharepoint-sites] paramètres SPO (pont) indisponibles:", errorMessage(e));
      }

      const enriched = sites.map((s) => ({
        ...s,
        settings: settingsByUrl.get(normUrl(s.url)) ?? null,
      }));

      return { supported: true, sites: enriched };
    } catch (error) {
      if (graphStatus(error) === 403) throw error;
      console.error("[/api/reports/sharepoint-sites GET]", errorMessage(error));
      throw new ApiError(500, "Erreur lors de la récupération du rapport.");
    }
  }
);
