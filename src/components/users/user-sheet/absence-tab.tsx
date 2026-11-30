"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api";
import type { MailboxSettings } from "@/services/graph/users";
import { PermissionWarning, type TabProps } from "./shared";

export function AbsenceTab({ user, open, active }: TabProps) {
  const { toast } = useToast();

  // ── Absence (OOO + Teams) ─────────────────────────────────────────
  const {
    data: mailboxSettings,
    isLoading: mailboxLoading,
    error: mailboxError,
    refetch: refetchMailbox,
  } = useQuery<MailboxSettings>({
    queryKey: ["user-mailbox", user.id],
    queryFn: () => apiFetch<MailboxSettings>(`/api/users/${user.id}/mailbox-settings`),
    enabled: open && active,
    retry: false,
  });

  const [oooStatus, setOooStatus] = useState<"disabled" | "alwaysEnabled">("disabled");
  const [oooInternal, setOooInternal] = useState("");
  const [oooExternal, setOooExternal] = useState("");
  const [teamsMessage, setTeamsMessage] = useState("");
  const [teamsError, setTeamsError] = useState<string | null>(null);

  // Formulaire réinitialisé sur les valeurs du serveur à chaque nouvelle réponse (chargement,
  // rechargement après enregistrement) — ajusté pendant le rendu plutôt que dans un effet.
  const [syncedSettings, setSyncedSettings] = useState<MailboxSettings | undefined>(undefined);
  if (mailboxSettings !== syncedSettings) {
    setSyncedSettings(mailboxSettings);
    const s = mailboxSettings?.automaticRepliesSetting;
    if (s) {
      setOooStatus(s.status === "disabled" ? "disabled" : "alwaysEnabled");
      setOooInternal(s.internalReplyMessage ?? "");
      setOooExternal(s.externalReplyMessage ?? "");
    }
  }

  const saveOoo = useMutation({
    mutationFn: () =>
      apiFetch(`/api/users/${user.id}/mailbox-settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetName: user.displayName,
          automaticRepliesSetting: {
            status: oooStatus,
            internalReplyMessage: oooInternal,
            externalReplyMessage: oooExternal,
            externalAudienceScope: oooStatus === "disabled" ? "none" : "all",
          },
        }),
      }),
    onSuccess: () => {
      refetchMailbox();
      toast({ title: "Réponse automatique mise à jour" });
    },
    onError: (err: Error) =>
      toast({ title: "Erreur", description: err.message, variant: "destructive" }),
  });

  const saveTeams = useMutation({
    mutationFn: () =>
      apiFetch(`/api/users/${user.id}/teams-presence`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: teamsMessage, targetName: user.displayName }),
      }),
    onSuccess: () => {
      toast({ title: "Message Teams mis à jour" });
      setTeamsError(null);
    },
    onError: (err: Error) => {
      setTeamsError(err.message ?? "Erreur");
      toast({ title: "Erreur Teams", description: err.message, variant: "destructive" });
    },
  });

  if (!active) return null;

  return (
    <div className="space-y-6">
      {/* Réponse automatique (OOO) */}
      <div>
        <h3 className="font-medium text-sm flex items-center gap-2 mb-4">
          <BellOff className="h-4 w-4" />
          Réponse automatique (absence mail)
        </h3>
        {mailboxError && mailboxError.message === "permission_denied" ? (
          <PermissionWarning message="La permission MailboxSettings.ReadWrite doit être ajoutée dans l'enregistrement Azure AD (Permissions API > Microsoft Graph > Délégué > MailboxSettings.ReadWrite) et le consentement administrateur accordé. Si la permission vient d'être ajoutée, déconnectez-vous puis reconnectez-vous pour actualiser le token." />
        ) : mailboxError ? (
          <Notice variant="error" className="rounded-lg p-3">
            <p className="font-medium mb-1">Erreur lors de la récupération</p>
            <p className="text-xs font-mono break-all">{mailboxError.message}</p>
          </Notice>
        ) : null}
        {mailboxLoading && (
          <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        )}
        {!mailboxLoading && !mailboxError && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium">Statut</span>
              <Select value={oooStatus} onValueChange={(v) => setOooStatus(v as "disabled" | "alwaysEnabled")}>
                <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="disabled">Désactivée</SelectItem>
                  <SelectItem value="alwaysEnabled">Activée</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {oooStatus === "alwaysEnabled" && (
              <>
                <div>
                  <label className="text-xs font-medium text-foreground/60 mb-1 block">Message interne (collègues)</label>
                  <textarea
                    className="w-full border rounded-md p-2 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-primary"
                    rows={3}
                    value={oooInternal}
                    onChange={(e) => setOooInternal(e.target.value)}
                    placeholder="Message envoyé aux personnes du même domaine..."
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-foreground/60 mb-1 block">Message externe (autres domaines)</label>
                  <textarea
                    className="w-full border rounded-md p-2 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-primary"
                    rows={3}
                    value={oooExternal}
                    onChange={(e) => setOooExternal(e.target.value)}
                    placeholder="Message envoyé aux expéditeurs externes..."
                  />
                </div>
              </>
            )}
            <Button onClick={() => saveOoo.mutate()} disabled={saveOoo.isPending} className="w-full">
              {saveOoo.isPending ? "Enregistrement..." : "Enregistrer"}
            </Button>
          </div>
        )}
      </div>

      <Separator />

      {/* Message Teams */}
      <div>
        <h3 className="font-medium text-sm flex items-center gap-2 mb-1">
          <BellOff className="h-4 w-4" />
          Message de statut Teams
        </h3>
        <p className="text-xs text-foreground/50 mb-3">
          Visible dans Teams par les autres utilisateurs. Requiert{" "}
          <code className="font-mono bg-foreground/5 px-1 rounded">Presence.ReadWrite.All</code>.
        </p>
        {teamsError && teamsError.toLowerCase().includes("permission") && (
          <PermissionWarning message="La permission Presence.ReadWrite.All est requise dans l'enregistrement Azure AD." />
        )}
        <div className="space-y-2">
          <Input
            placeholder="Ex : En congés jusqu'au 31 mars — contacter support@..."
            value={teamsMessage}
            onChange={(e) => setTeamsMessage(e.target.value)}
            maxLength={280}
          />
          <div className="flex items-center justify-between">
            <span className="text-xs text-foreground/30">{teamsMessage.length}/280</span>
            <Button size="sm" onClick={() => saveTeams.mutate()} disabled={saveTeams.isPending || !teamsMessage.trim()}>
              {saveTeams.isPending ? "Envoi..." : "Définir le message"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
