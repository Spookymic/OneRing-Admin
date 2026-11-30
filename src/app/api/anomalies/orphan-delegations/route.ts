import { graphRoute } from "@/lib/api-route";
import { ApiError, errorMessage } from "@/lib/api-error";
import { listOrphanDelegations, type DelegationType } from "@/services/exchange/shared-mailboxes";
import { getDeletedUserSidMap } from "@/services/graph/directory";

export interface OrphanDelegation {
  mailbox: string;
  mailboxMail: string;
  type: DelegationType;
  sid: string;
  deletedName: string | null;
  deletedDate: string | null;
}

/**
 * Rapport global des délégations orphelines : parcourt toutes les boîtes partagées et liste
 * les permissions (Accès complet / Envoyer en tant que / de la part de) dont le titulaire est
 * un compte supprimé (SID non résolu). Best-effort : tente de retrouver le nom via la corbeille.
 *
 * Coûteux (un appel pont par boîte) → à charger à la demande.
 */
export const GET = graphRoute({ name: "anomalies/orphan-delegations GET" }, async ({ token }) => {
  try {
    // Un seul appel pont (scan côté PowerShell) + une lecture de la corbeille Azure.
    const [raw, deleted] = await Promise.all([
      listOrphanDelegations(),
      getDeletedUserSidMap(token),
    ]);

    const out: OrphanDelegation[] = raw.map((o) => {
      const rec = deleted.get(o.sid.toLowerCase());
      return {
        mailbox: o.mailbox,
        mailboxMail: o.mailboxMail,
        type: o.type,
        sid: o.sid,
        deletedName: rec?.displayName ?? null,
        deletedDate: rec?.deletedDateTime ?? null,
      };
    });
    return { supported: true, orphans: out };
  } catch (error) {
    const message = errorMessage(error);
    if (message.includes("Pont Exchange non configuré")) {
      return { supported: false, orphans: [] };
    }
    console.error("[/api/anomalies/orphan-delegations GET]", message);
    throw new ApiError(500, "Erreur lors de l'analyse des délégations.");
  }
});
