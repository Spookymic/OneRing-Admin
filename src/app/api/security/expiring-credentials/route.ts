import { z } from "zod";
import { graphRoute } from "@/lib/api-route";
import {
  getCredentialUsageIndex, listExpiringCredentials, withUsage,
} from "@/services/graph/applications";
import { syncAndLoadAppCreators } from "@/services/app-creators";

const querySchema = z.object({
  days: z.coerce.number().int().min(0).max(100_000).default(30),
  usage: z.enum(["0", "1"]).default("0"),
});

// GET /api/security/expiring-credentials?days=30&usage=1
// usage=1 : ajoute la dernière utilisation de chaque secret/certificat et de son application.
// Sans droit de lecture des applications → fonctionnalité indisponible (pas une erreur bloquante).
export const GET = graphRoute(
  { name: "security/expiring-credentials", query: querySchema, forbidden: { supported: false, credentials: [] } },
  async ({ token, query: { days, usage } }) => {
    const now = Date.now();
    const detailed = usage === "1";
    const [credentials, index, creators] = await Promise.all([
      listExpiringCredentials(token, days, now),
      detailed ? getCredentialUsageIndex(token) : Promise.resolve(null),
      detailed ? syncAndLoadAppCreators(token) : Promise.resolve(undefined),
    ]);
    if (!index) return { supported: true, credentials };
    return { supported: true, usageSupported: index.supported, credentials: withUsage(credentials, index, now, creators) };
  }
);
