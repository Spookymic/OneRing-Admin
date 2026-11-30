"use client";

import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Copy, Inbox, RefreshCw } from "lucide-react";
import { IndexProgress } from "@/components/mailboxes/index-progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ExportButton } from "@/components/ui/export-button";
import { Skeleton } from "@/components/ui/skeleton";
import { useUserSharedMailboxes } from "@/hooks/use-user-shared-mailboxes";
import { DELEGATION_LABELS, delegationsOf } from "@/lib/mailbox-access";
import { PermissionWarning, type TabProps } from "./shared";

interface Props extends TabProps {
  /** Ouvre la copie des délégations vers un autre utilisateur. */
  onCopy: () => void;
}

export function MailboxesTab({ user, open, active, onCopy }: Props) {
  // ── Boîtes partagées (délégations directes, via l'index du pont Exchange) ──
  const {
    data: sharedMailboxesStatus,
    mailboxes: sharedMailboxes,
    isLoading: sharedMailboxesLoading,
    error: sharedMailboxesError,
    indexing: sharedMailboxesIndexing,
    refresh: refreshSharedMailboxes,
    refreshing: sharedMailboxesRefreshing,
  } = useUserSharedMailboxes(user.id, open && active);

  if (!active) return null;

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-medium text-sm flex items-center gap-2">
          <Inbox className="h-4 w-4" />
          Boîtes partagées ({sharedMailboxes?.length ?? 0})
        </h3>
        <div className="flex items-center gap-2">
          <ExportButton
            fileBase={`boites-partagees-${user.userPrincipalName}`}
            disabled={!sharedMailboxes || sharedMailboxes.length === 0}
            sheets={() => [{
              name: "Boîtes partagées",
              columns: [
                { header: "Nom", key: "nom", width: 36 },
                { header: "Adresse mail", key: "mail", width: 34 },
                { header: "Accès complet", key: "fullAccess", width: 16 },
                { header: "Envoyer en tant que", key: "sendAs", width: 20 },
                { header: "Envoyer de la part de", key: "sendOnBehalf", width: 22 },
              ],
              rows: (sharedMailboxes ?? []).map((m) => ({
                nom: m.displayName,
                mail: m.mail,
                fullAccess: m.fullAccess ? "Oui" : "",
                sendAs: m.sendAs ? "Oui" : "",
                sendOnBehalf: m.sendOnBehalf ? "Oui" : "",
              })),
            }]}
          />
          <Button
            size="sm" variant="outline"
            onClick={onCopy}
            disabled={!sharedMailboxes || sharedMailboxes.length === 0}
            title="Copier les délégations sur boîtes partagées de cet utilisateur vers un autre utilisateur"
          >
            <Copy className="h-3 w-3 mr-1" />
            Copier vers…
          </Button>
        </div>
      </div>
      {sharedMailboxesLoading ? (
        <div className="space-y-2">
          <p className="text-xs text-foreground/40">Connexion au pont Exchange...</p>
          {Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
        </div>
      ) : sharedMailboxesIndexing && sharedMailboxesStatus ? (
        <IndexProgress done={sharedMailboxesStatus.done} total={sharedMailboxesStatus.total} />
      ) : sharedMailboxesError ? (
        sharedMailboxesError.message === "exchange_forbidden" ? (
          <PermissionWarning message="Un rôle Exchange Administrator est requis pour afficher les boîtes partagées de l'utilisateur." />
        ) : (
          <p className="text-sm text-red-500">{sharedMailboxesError.message}</p>
        )
      ) : sharedMailboxes?.length === 0 ? (
        <p className="text-sm text-foreground/40 text-center py-4">Aucune boîte partagée</p>
      ) : (
        <div className="space-y-1">
          {sharedMailboxes?.map((m) => (
            <div key={m.mail} className="rounded-md border px-3 py-2 text-sm min-w-0">
              <div className="flex items-center justify-between gap-2 min-w-0">
                <span className="truncate font-medium">{m.displayName}</span>
                <div className="flex flex-wrap justify-end gap-1 shrink-0">
                  {delegationsOf(m).map((t) => (
                    <Badge key={t} variant="outline" className="text-xs">{DELEGATION_LABELS[t]}</Badge>
                  ))}
                </div>
              </div>
              <div className="text-xs text-foreground/40 truncate">{m.mail}</div>
            </div>
          ))}
        </div>
      )}
      {sharedMailboxesStatus?.ready && !sharedMailboxesError && (
        <div className="flex items-center justify-between gap-2 mt-3 text-xs text-foreground/40">
          <span>
            {sharedMailboxesRefreshing
              ? `Actualisation en cours (${sharedMailboxesStatus.done}/${sharedMailboxesStatus.total})...`
              : sharedMailboxesStatus.builtAt
                ? `Analyse du ${format(new Date(sharedMailboxesStatus.builtAt), "dd/MM HH:mm", { locale: fr })} · ${sharedMailboxesStatus.total} boîte(s) partagée(s)`
                : null}
            {sharedMailboxesStatus.failed > 0 && ` · ${sharedMailboxesStatus.failed} illisible(s)`}
          </span>
          <Button
            size="sm" variant="ghost" className="h-7 px-2 text-xs"
            onClick={() => refreshSharedMailboxes()}
            disabled={sharedMailboxesRefreshing}
            title="Relancer l'analyse des délégations sur toutes les boîtes partagées"
          >
            <RefreshCw className={`h-3 w-3 mr-1 ${sharedMailboxesRefreshing ? "animate-spin" : ""}`} />
            Actualiser
          </Button>
        </div>
      )}
    </div>
  );
}
