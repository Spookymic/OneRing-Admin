"use client";

import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { CheckCircle, Download, Wifi, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Loader } from "@/components/ui/loader";
import { Notice } from "@/components/ui/notice";
import { apiFetch } from "@/lib/api";
import { csvCell } from "@/lib/csv";
import type { SignInLog } from "@/services/graph/users";
import { PermissionWarning, type TabProps } from "./shared";

export function SignInsTab({ user, open, active }: TabProps) {
  // ── Connexions ───────────────────────────────────────────────────
  const {
    data: signInLogs,
    isLoading: signInsLoading,
    error: signInsError,
  } = useQuery<SignInLog[]>({
    queryKey: ["user-signins", user.id],
    queryFn: () => apiFetch<SignInLog[]>(`/api/users/${user.id}/signin-logs`),
    enabled: open && active,
    retry: false,
  });

  if (!active) return null;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-medium text-sm flex items-center gap-2">
          <Wifi className="h-4 w-4" />
          Historique de connexion (50 dernières)
        </h3>
        {!signInsLoading && !signInsError && signInLogs && signInLogs.length > 0 && (
          <Button
            size="sm"
            variant="outline"
            className="text-xs h-7"
            onClick={() => {
              const header = "Date,Application,Résultat,IP,Lieu,Client";
              const rows = signInLogs.map((log) => {
                const success = log.status.errorCode === 0 ? "Succès" : "Échec";
                const location = [log.location?.city, log.location?.countryOrRegion].filter(Boolean).join(" - ") || "";
                return [
                  csvCell(new Date(log.createdDateTime).toLocaleString("fr-FR")),
                  csvCell(log.appDisplayName || ""),
                  csvCell(success),
                  csvCell(log.ipAddress || ""),
                  csvCell(location),
                  csvCell(log.clientAppUsed || ""),
                ].join(",");
              });
              const csv = [header, ...rows].join("\n");
              const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `connexions-${user.userPrincipalName}-${new Date().toISOString().slice(0, 10)}.csv`;
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            <Download className="h-3 w-3 mr-1" />
            Exporter CSV
          </Button>
        )}
      </div>
      {signInsError && signInsError.message === "permission_denied" && (
        <PermissionWarning message="La permission AuditLog.Read.All est requise dans l'enregistrement Azure AD (puis reconnexion) pour accéder aux journaux de connexion." />
      )}
      {signInsError && signInsError.message !== "permission_denied" && (
        <Notice variant="error" className="rounded-lg p-3">
          <p className="font-medium mb-1">Erreur lors de la récupération</p>
          <p className="text-xs font-mono break-all">{signInsError.message}</p>
        </Notice>
      )}
      {!signInsError && (
        <p className="text-xs text-foreground/40 mb-3 -mt-2">
          Journal détaillé Entra (~30 derniers jours, connexions interactives). Le « dernier accès »
          des listes se base sur le résumé <span className="font-mono">signInActivity</span> (inclut le
          non-interactif) et peut donc différer.
        </p>
      )}
      {signInsLoading && (
        <div className="py-10"><Loader label="Chargement des connexions…" /></div>
      )}
      {!signInsLoading && !signInsError && signInLogs?.length === 0 && (
        <p className="text-sm text-foreground/40 text-center py-6">
          Aucune connexion dans le journal détaillé (30 derniers jours).
        </p>
      )}
      {!signInsLoading && !signInsError && signInLogs && signInLogs.length > 0 && (
        <div className="space-y-1.5">
          {signInLogs.map((log) => {
            const success = log.status.errorCode === 0;
            const location = [log.location?.city, log.location?.countryOrRegion].filter(Boolean).join(", ");
            return (
              <div
                key={log.id}
                className={`rounded-lg border px-3 py-2.5 text-xs ${success ? "border-green-100 dark:border-green-900/60 bg-green-50 dark:bg-green-950/40" : "border-red-100 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40"}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-medium">
                    {success
                      ? <CheckCircle className="h-3.5 w-3.5 text-green-600 dark:text-green-400 shrink-0" />
                      : <XCircle className="h-3.5 w-3.5 text-red-500 shrink-0" />}
                    <span className={success ? "text-green-800 dark:text-green-300" : "text-red-700 dark:text-red-300"}>
                      {log.appDisplayName || "Application inconnue"}
                    </span>
                  </div>
                  <span className="text-foreground/40 whitespace-nowrap shrink-0">
                    {format(new Date(log.createdDateTime), "dd MMM HH:mm", { locale: fr })}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-foreground/50">
                  {log.ipAddress && <span>{log.ipAddress}</span>}
                  {location && <span>{location}</span>}
                  {log.clientAppUsed && <span>{log.clientAppUsed}</span>}
                </div>
                {!success && log.status.failureReason && (
                  <p className="mt-1 text-red-600 font-medium">{log.status.failureReason}</p>
                )}
                {!success && log.status.additionalDetails && (
                  <p className="text-red-500 opacity-80">{log.status.additionalDetails}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
