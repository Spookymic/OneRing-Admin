import { z } from "zod";
import { graphRoute } from "@/lib/api-route";
import { getMailForwarding } from "@/services/exchange/forwarding";

const querySchema = z.object({
  account: z.string().min(3).max(320),
  scanRules: z.enum(["0", "1"]).default("0"),
});

// GET /api/mailboxes/forwarding?account=<upn|smtp>&scanRules=0|1 — lecture seule.
// Canal app-only : les règles de boîte d'autrui ne sont lisibles que par un admin Exchange.
export const GET = graphRoute(
  { name: "mailboxes/forwarding GET", query: querySchema, guard: "exchange", invalidMessage: "Paramètre account invalide" },
  ({ query }) => getMailForwarding(query.account, query.scanRules === "1")
);
