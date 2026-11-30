import { z } from "zod";
import { graphRoute } from "@/lib/api-route";
import { ApiError, errorMessage, graphStatus } from "@/lib/api-error";
import { getCopilotUsage } from "@/services/graph/copilot";
import { COPILOT_PERIODS, type CopilotPeriod, type CopilotUsageResponse } from "@/lib/copilot";

const querySchema = z.object({
  period: z.coerce
    .number()
    .default(28)
    .refine((n) => COPILOT_PERIODS.includes(n as CopilotPeriod)),
});

// GET /api/copilot/usage?period=7|28|90|180 — lecture seule (rapport Graph Reports.Read.All)
export const GET = graphRoute(
  { name: "copilot/usage GET", query: querySchema, invalidMessage: "period invalide (7, 28, 90 ou 180)" },
  async ({ token, query }) => {
    const period = query.period as CopilotPeriod;
    try {
      return await getCopilotUsage(token, period);
    } catch (error) {
      // Permission Reports.Read.All absente / rôle insuffisant → dégradation propre
      if (graphStatus(error) === 403) {
        const body: CopilotUsageResponse = {
          supported: false, period, reportRefreshDate: null, periodStart: null, concealed: false,
          licenses: [], apps: [], users: [],
        };
        return body;
      }
      console.error("[/api/copilot/usage GET]", errorMessage(error));
      throw new ApiError(500, "Erreur lors de la récupération du rapport Copilot.");
    }
  }
);
