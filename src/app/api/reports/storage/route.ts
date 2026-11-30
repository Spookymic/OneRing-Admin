import { z } from "zod";
import { graphRoute } from "@/lib/api-route";
import { ApiError, errorMessage, graphStatus } from "@/lib/api-error";
import { getOneDriveUsage, getMailboxUsage, getSharePointUsage } from "@/services/graph/reports";
import { getMailboxQuotas } from "@/services/exchange/mailbox-quotas";

const querySchema = z.object({
  type: z.enum(["onedrive", "exchange", "sharepoint"]),
});

const FETCHERS = {
  onedrive: getOneDriveUsage,
  exchange: getMailboxUsage,
  sharepoint: getSharePointUsage,
};

// GET /api/reports/storage?type=onedrive|exchange|sharepoint
// Permission Reports.Read.All absente (403) → dégradation propre (pas d'erreur bloquante).
export const GET = graphRoute(
  {
    name: "reports/storage GET",
    query: querySchema,
    invalidMessage: "type invalide (onedrive|exchange|sharepoint)",
    forbidden: { supported: false, items: [] },
  },
  async ({ token, query: { type } }) => {
    try {
      const items = await FETCHERS[type](token);

      // Exchange : le quota du rapport Graph est peu fiable (souvent 50 Go). On le remplace par
      // le vrai ProhibitSendReceiveQuota via le pont Exchange (un seul appel). Dégradation propre
      // si le pont est indisponible : on conserve la valeur du rapport.
      if (type === "exchange") {
        try {
          const quotas = await getMailboxQuotas();
          const byKey = new Map<string, number>();
          for (const q of quotas) {
            if (q.upn) byKey.set(q.upn.toLowerCase(), q.bytes);
            if (q.smtp) byKey.set(q.smtp.toLowerCase(), q.bytes);
          }
          for (const it of items) {
            const real = byKey.get((it.detail ?? "").toLowerCase());
            if (real && real > 0) it.allocated = real;
          }
        } catch (e) {
          console.error("[/api/reports/storage] quotas Exchange (pont) indisponibles:", errorMessage(e));
        }
      }

      return { supported: true, items };
    } catch (error) {
      if (graphStatus(error) === 403) throw error;
      console.error("[/api/reports/storage GET]", errorMessage(error));
      throw new ApiError(500, "Erreur lors de la récupération du rapport.");
    }
  }
);
