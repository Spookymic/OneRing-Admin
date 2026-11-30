import { graphRoute, idParams } from "@/lib/api-route";
import { getUser } from "@/services/graph/users";
import { getUsersSharedMailboxAccess } from "@/services/exchange/shared-mailboxes";
import type { UserSharedMailboxesResponse } from "@/lib/mailbox-access";

/**
 * GET /api/users/[id]/shared-mailboxes[?refresh=1] — boîtes partagées sur lesquelles l'utilisateur
 * détient une délégation directe (Accès complet / Envoyer en tant que / de la part de).
 *
 * Réponse non bloquante : tant que l'index des délégations du pont n'est pas prêt, `mailboxes` est
 * absent et `done`/`total` indiquent la progression — le client rappelle la route (chaque appel fait
 * avancer l'index de ~8 s). Lecture via le pont Exchange app-only : réservée aux admins Exchange.
 */
export const GET = graphRoute(
  { name: "users/[id]/shared-mailboxes GET", params: idParams, guard: "exchange" },
  async ({ req, token, params: { id } }) => {
    const refresh = req.nextUrl.searchParams.get("refresh") === "1";
    const user = await getUser(token, id);
    const upn = user.userPrincipalName;
    const { access, ...status } = await getUsersSharedMailboxAccess([upn], refresh);
    const body: UserSharedMailboxesResponse = access ? { ...status, mailboxes: access[upn] ?? [] } : status;
    return body;
  }
);
