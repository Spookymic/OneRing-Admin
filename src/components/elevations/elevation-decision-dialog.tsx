"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { elevationsQuery } from "@/hooks/use-elevations";
import { apiFetch } from "@/lib/api";
import { errorMessage } from "@/lib/api-error";
import { formatDateTime } from "@/lib/format";
import {
  JUSTIFICATION_MAX, JUSTIFICATION_MIN, type ElevationAction, type ElevationRequest,
} from "@/lib/elevations";

export interface ElevationDecision {
  request: ElevationRequest;
  action: ElevationAction;
}

const TITLES: Record<ElevationAction, string> = {
  approve: "Approuver l'élévation",
  deny: "Refuser l'élévation",
  revoke: "Révoquer l'approbation",
};

const CONFIRM: Record<ElevationAction, string> = {
  approve: "Approuver",
  deny: "Refuser",
  revoke: "Révoquer",
};

const DONE: Record<ElevationAction, string> = {
  approve: "Élévation approuvée",
  deny: "Élévation refusée",
  revoke: "Approbation révoquée",
};

/** Message lisible pour les refus de /api/elevations/*. */
export function elevationErrorMessage(message: string): string {
  if (message === "intune_forbidden") {
    return "Droits insuffisants : rôle Administrateur Intune (ou Administrateur général) et permission Intune « Elevation requests » requis.";
  }
  return message;
}

function postDecision(id: string, action: ElevationAction, justification: string) {
  return apiFetch(`/api/elevations/${encodeURIComponent(id)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, justification }),
  });
}

function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-2">
      <dt className="text-foreground/50">{label}</dt>
      <dd className="break-all">{value}</dd>
    </div>
  );
}

/**
 * Décision sur une demande d'élévation EPM, avec justification obligatoire (enregistrée dans Intune
 * et dans l'audit). Une approbation peut être révoquée depuis le toast ou l'historique.
 */
export function ElevationDecisionDialog({ decision, onClose }: { decision: ElevationDecision | null; onClose: () => void }) {
  const [justification, setJustification] = useState("");
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: elevationsQuery.queryKey });
    queryClient.invalidateQueries({ queryKey: ["audit"] });
  };

  function close() {
    setJustification("");
    onClose();
  }

  async function apply() {
    if (!decision) return;
    const { request, action } = decision;
    const app = request.applicationDetail?.fileName ?? "l'application";
    setLoading(true);
    try {
      await postDecision(request.id, action, justification.trim());
      refresh();
      toast({
        title: DONE[action],
        description: `${app} — ${request.requestedByUserPrincipalName ?? ""}`,
        ...(action === "approve"
          ? {
              action: {
                label: "Révoquer",
                onClick: () => {
                  postDecision(request.id, "revoke", "Approbation annulée depuis OneRing")
                    .then(() => toast({ title: "Approbation révoquée" }))
                    .catch((e) => toast({ title: "Révocation impossible", description: elevationErrorMessage(errorMessage(e)), variant: "destructive" }))
                    .finally(refresh);
                },
              },
            }
          : {}),
      });
      close();
    } catch (e) {
      toast({ title: "Erreur", description: elevationErrorMessage(errorMessage(e)), variant: "destructive" });
      refresh();
    } finally {
      setLoading(false);
    }
  }

  const action = decision?.action;
  const request = decision?.request;
  const app = request?.applicationDetail;
  const valid = justification.trim().length >= JUSTIFICATION_MIN;

  return (
    <Dialog open={decision != null} onOpenChange={(o) => !o && !loading && close()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{action ? TITLES[action] : ""}</DialogTitle>
        </DialogHeader>
        {request && action && (
          <div className="space-y-3 text-sm">
            <dl className="space-y-1 rounded-md border p-3 text-xs">
              <Detail label="Utilisateur" value={request.requestedByUserPrincipalName} />
              <Detail label="Poste" value={request.deviceName} />
              <Detail label="Fichier" value={app?.fileName} />
              <Detail label="Chemin" value={app?.filePath} />
              <Detail label="Éditeur" value={app?.publisherName} />
              <Detail label="Produit" value={[app?.productName, app?.productVersion].filter(Boolean).join(" ") || null} />
              <Detail label="Description" value={app?.fileDescription} />
              <Detail label="Empreinte" value={app?.fileHash} />
              <Detail label="Demandée le" value={formatDateTime(request.requestCreatedDateTime)} />
              <Detail label="Expire le" value={action !== "revoke" ? formatDateTime(request.requestExpiryDateTime) : null} />
              <Detail label="Motif" value={request.requestJustification} />
            </dl>
            {action === "approve" && !app?.publisherName && (
              <p className="text-amber-700 dark:text-amber-400 text-xs">
                Fichier sans éditeur identifié (non signé) : vérifiez l&apos;empreinte avant d&apos;approuver.
              </p>
            )}
            <p className="text-foreground/60 text-xs">
              {action === "approve" && "L'utilisateur pourra exécuter ce fichier avec élévation sur ce poste. Annulable (révocation)."}
              {action === "deny" && "Refus définitif. Intune ne prévient pas l'utilisateur : informez-le si nécessaire."}
              {action === "revoke" && "L'approbation est retirée : l'utilisateur ne pourra plus lancer l'élévation."}
            </p>
            <label className="block space-y-1">
              <span className="text-xs font-medium">Justification (enregistrée dans Intune)</span>
              <textarea
                value={justification}
                onChange={(e) => setJustification(e.target.value)}
                maxLength={JUSTIFICATION_MAX}
                rows={3}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                placeholder={action === "approve" ? "Ex. : logiciel validé, ticket #1234" : "Motif"}
              />
            </label>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={loading}>Annuler</Button>
          <Button
            variant={action === "approve" ? "default" : "destructive"}
            onClick={apply}
            disabled={loading || !valid}
          >
            {loading ? "En cours..." : action ? CONFIRM[action] : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
