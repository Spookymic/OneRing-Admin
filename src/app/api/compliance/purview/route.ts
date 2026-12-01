import { graphRoute } from "@/lib/api-route";
import { toSection, type PurviewResponse } from "@/lib/compliance";
import { listRetentionLabels, listSensitivityLabels } from "@/services/graph/compliance-purview";

// GET /api/compliance/purview — étiquettes de confidentialité et de rétention (lecture seule).
// Les stratégies de rétention et la DLP n'ont pas d'API Graph (portail Purview uniquement).
export const GET = graphRoute(
  {
    name: "compliance/purview",
    forbidden: { sensitivity: { status: "forbidden" }, retention: { status: "forbidden" } } satisfies PurviewResponse,
  },
  async ({ token }): Promise<PurviewResponse> => {
    const [sensitivity, retention] = await Promise.all([
      toSection(() => listSensitivityLabels(token)),
      toSection(() => listRetentionLabels(token)),
    ]);
    return { sensitivity, retention };
  }
);
