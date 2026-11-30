import { graphRoute } from "@/lib/api-route";
import { errorMessage } from "@/lib/api-error";
import { isExchangeAdmin } from "@/lib/admin-guard";
import { getForwardingSummary } from "@/services/exchange/forwarding";

// GET /api/mailboxes/forwarding/summary — transferts au niveau boîte sur tout le tenant. Lecture seule.
export const GET = graphRoute({ name: "mailboxes/forwarding/summary GET" }, async ({ token }) => {
  try {
    // Canal app-only : réservé aux comptes ayant un rôle Exchange (droits du compte connecté)
    if (!(await isExchangeAdmin(token))) {
      return { supported: false, reason: "exchange_forbidden", forwards: [] };
    }
    return { supported: true, forwards: await getForwardingSummary() };
  } catch (error) {
    console.error("[/api/mailboxes/forwarding/summary GET]", errorMessage(error));
    // Pont indisponible : le tableau de bord affiche la section comme indisponible
    return { supported: false, reason: "bridge_unavailable", forwards: [] };
  }
});
