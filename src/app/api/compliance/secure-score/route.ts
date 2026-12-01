import { graphRoute } from "@/lib/api-route";
import { buildControlRows, scoreHistory, toSection, type SecureScoreResponse } from "@/lib/compliance";
import { getSecureScores, listControlProfiles } from "@/services/graph/compliance-secure-score";

// GET /api/compliance/secure-score — Microsoft Secure Score (SecurityEvents.Read.All) :
// historique 90 jours, comparaisons et recommandations croisées avec le dernier relevé.
export const GET = graphRoute(
  {
    name: "compliance/secure-score",
    forbidden: { score: { status: "forbidden" }, controls: { status: "forbidden" } } satisfies SecureScoreResponse,
  },
  async ({ token }): Promise<SecureScoreResponse> => {
    const [scores, profiles] = await Promise.all([
      toSection(() => getSecureScores(token)),
      toSection(() => listControlProfiles(token)),
    ]);
    const controlScores = scores.status === "ok" ? scores.data.controlScores : [];
    return {
      score: scores.status === "ok"
        ? {
            status: "ok",
            data: {
              history: scoreHistory(scores.data.history),
              averages: scores.data.averages,
              enabledServices: scores.data.enabledServices,
            },
          }
        : scores,
      controls: profiles.status === "ok"
        ? { status: "ok", data: buildControlRows(profiles.data, controlScores) }
        : profiles,
    };
  }
);
