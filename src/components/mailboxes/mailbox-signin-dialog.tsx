"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { usersQuery } from "@/hooks/use-directory";
import { apiFetch } from "@/lib/api";
import { errorMessage } from "@/lib/api-error";

export interface SigninTarget {
  id: string;
  displayName: string;
  mail: string | null;
}

export interface SigninChange {
  mailboxes: SigninTarget[];
  /** false = bloquer la connexion (désactiver le compte), true = l'autoriser à nouveau. */
  enable: boolean;
}

interface Props {
  change: SigninChange | null;
  onClose: () => void;
}

/** Active ou désactive les comptes ; renvoie les boîtes en échec (avec le motif). */
async function setEnabled(mailboxes: SigninTarget[], enable: boolean) {
  const results = await Promise.allSettled(
    mailboxes.map((m) =>
      apiFetch(`/api/users/${m.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountEnabled: enable }),
      })
    )
  );
  const done = mailboxes.filter((_, i) => results[i].status === "fulfilled");
  const failed = mailboxes
    .map((m, i) => ({ m, r: results[i] }))
    .filter((x): x is { m: SigninTarget; r: PromiseRejectedResult } => x.r.status === "rejected")
    .map(({ m, r }) => `${m.displayName} : ${errorMessage(r.reason)}`);
  return { done, failed };
}

/**
 * Confirmation du blocage (ou du rétablissement) de la connexion des comptes de boîtes partagées.
 * Désactiver le compte n'affecte pas la boîte aux lettres : les délégations continuent de fonctionner.
 * Chaque changement est journalisé (ACCOUNT_DISABLE / ACCOUNT_ENABLE) et annulable.
 */
export function MailboxSigninDialog({ change, onClose }: Props) {
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: usersQuery.queryKey });
    queryClient.invalidateQueries({ queryKey: ["audit"] });
  };

  async function apply() {
    if (!change) return;
    setLoading(true);
    const { mailboxes, enable } = change;
    try {
      const { done, failed } = await setEnabled(mailboxes, enable);
      refresh();
      if (failed.length > 0) {
        toast({
          title: `${failed.length} échec(s) sur ${mailboxes.length}`,
          description: failed.slice(0, 3).join(" — "),
          variant: "destructive",
        });
      }
      if (done.length > 0) {
        toast({
          title: enable ? "Connexion autorisée" : "Connexion bloquée",
          description:
            done.length === 1
              ? `« ${done[0].displayName} »`
              : `${done.length} boîtes partagées`,
          action: {
            label: "Annuler",
            onClick: () => {
              setEnabled(done, !enable).then(({ failed: undoFailed }) => {
                refresh();
                toast(
                  undoFailed.length > 0
                    ? { title: "Annulation partielle", description: undoFailed.slice(0, 3).join(" — "), variant: "destructive" }
                    : { title: "Modification annulée" }
                );
              });
            },
          },
        });
      }
      onClose();
    } finally {
      setLoading(false);
    }
  }

  const count = change?.mailboxes.length ?? 0;
  const single = count === 1 ? change?.mailboxes[0] : null;

  return (
    <Dialog open={change != null} onOpenChange={(o) => !o && !loading && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{change?.enable ? "Autoriser la connexion" : "Bloquer la connexion"}</DialogTitle>
        </DialogHeader>
        {change && (
          <div className="space-y-3 text-sm">
            <p>
              Le compte de{" "}
              {single ? (
                <strong>« {single.displayName} »</strong>
              ) : (
                <strong>{count} boîtes partagées</strong>
              )}{" "}
              {change.enable
                ? "pourra de nouveau être utilisé pour se connecter."
                : "ne pourra plus être utilisé pour se connecter (compte désactivé)."}
            </p>
            {!change.enable && (
              <p className="text-foreground/60">
                La boîte aux lettres continue de fonctionner normalement : les utilisateurs délégués y accèdent
                toujours avec leur propre compte. Bloquer la connexion supprime une porte d&apos;entrée inutile
                (mot de passe du compte de la boîte).
              </p>
            )}
            {!single && (
              <ul className="max-h-40 overflow-y-auto rounded-md border p-2 text-xs text-foreground/70">
                {change.mailboxes.map((m) => (
                  <li key={m.id} className="truncate">{m.displayName}{m.mail ? ` — ${m.mail}` : ""}</li>
                ))}
              </ul>
            )}
            <p className="text-xs text-foreground/50">
              Opération journalisée, annulable depuis le message de confirmation ou l&apos;historique.
            </p>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={loading}>Annuler</Button>
          <Button variant={change?.enable ? "default" : "destructive"} onClick={apply} disabled={loading}>
            {loading ? "En cours..." : change?.enable ? "Autoriser" : count > 1 ? `Bloquer (${count})` : "Bloquer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
