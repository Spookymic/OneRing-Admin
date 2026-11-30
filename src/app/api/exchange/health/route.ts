import { graphRoute } from "@/lib/api-route";
import { getBridgeHealth } from "@/services/exchange/client";

// État du pont Exchange (pour l'indicateur UI)
export const GET = graphRoute({ name: "exchange/health GET" }, async () => {
  const health = await getBridgeHealth();
  return { reachable: !!health, ...(health ?? {}) };
});
