"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Ban, Check, RefreshCw, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FilterChip } from "@/components/ui/filter-chip";
import { Notice } from "@/components/ui/notice";
import { EmptyRow, LoadingRow } from "@/components/ui/table-state-rows";
import { ExportButton } from "@/components/ui/export-button";
import { ElevationDecisionDialog, type ElevationDecision } from "@/components/elevations/elevation-decision-dialog";
import { elevationsQuery } from "@/hooks/use-elevations";
import { formatDateTime, timeAgo } from "@/lib/format";
import {
  ELEVATION_STATUS_LABELS, effectiveStatus, type ElevationRequest, type ElevationStatus,
} from "@/lib/elevations";

type StatusFilter = "pending" | "approved" | "denied" | "other" | "all";

const STATUS_BADGE: Partial<Record<ElevationStatus, string>> = {
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  approved: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  denied: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  revoked: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
};

const matchesFilter = (status: ElevationStatus, filter: StatusFilter) =>
  filter === "all" ||
  status === filter ||
  (filter === "other" && status !== "pending" && status !== "approved" && status !== "denied");

export default function ElevationsPage() {
  const [filter, setFilter] = useState<StatusFilter>("pending");
  const [search, setSearch] = useState("");
  const [decision, setDecision] = useState<ElevationDecision | null>(null);
  const { data, isLoading, error, refetch, isFetching, dataUpdatedAt } = useQuery(elevationsQuery);

  const items = data?.items ?? [];
  const withStatus = items.map((r) => ({ r, status: effectiveStatus(r) }));
  const count = (f: StatusFilter) => withStatus.filter((x) => matchesFilter(x.status, f)).length;

  const q = search.trim().toLowerCase();
  const rows = withStatus.filter(
    ({ r, status }) =>
      matchesFilter(status, filter) &&
      (!q ||
        [r.requestedByUserPrincipalName, r.deviceName, r.applicationDetail?.fileName, r.applicationDetail?.publisherName]
          .some((v) => (v ?? "").toLowerCase().includes(q)))
  );

  const ask = (request: ElevationRequest, action: ElevationDecision["action"]) => setDecision({ request, action });

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <h2 className="text-2xl font-bold">Demandes d&apos;élévation</h2>
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{rows.length} / {items.length}</Badge>
          <ExportButton
            fileBase="onering-elevations-epm"
            disabled={!data?.supported}
            sheets={() => [{
              name: "Élévations",
              columns: [
                { header: "Demandée le", key: "created", width: 18 },
                { header: "Utilisateur", key: "user", width: 34 },
                { header: "Poste", key: "device", width: 20 },
                { header: "Fichier", key: "file", width: 30 },
                { header: "Éditeur", key: "publisher", width: 28 },
                { header: "Motif", key: "reason", width: 40 },
                { header: "Statut", key: "status", width: 14 },
                { header: "Revu par", key: "reviewer", width: 30 },
                { header: "Justification", key: "review", width: 40 },
              ],
              rows: rows.map(({ r, status }) => ({
                created: formatDateTime(r.requestCreatedDateTime),
                user: r.requestedByUserPrincipalName ?? "",
                device: r.deviceName ?? "",
                file: r.applicationDetail?.fileName ?? "",
                publisher: r.applicationDetail?.publisherName ?? "",
                reason: r.requestJustification ?? "",
                status: ELEVATION_STATUS_LABELS[status],
                reviewer: r.reviewCompletedByUserPrincipalName ?? "",
                review: r.reviewerJustification ?? "",
              })),
            }]}
          />
          <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 mr-1 ${isFetching ? "animate-spin" : ""}`} />Actualiser
          </Button>
        </div>
      </div>
      <p className="text-sm text-foreground/60 mb-4">
        Élévations « validées par le support » d&apos;Intune Endpoint Privilege Management (30 derniers jours).
        Vérification automatique toutes les minutes{dataUpdatedAt ? ` — dernière : ${timeAgo(new Date(dataUpdatedAt).toISOString())}` : ""}.
      </p>

      {error && <Notice variant="error" className="mb-4">Erreur : {(error as Error).message}</Notice>}
      {data && !data.supported && (
        <Notice className="mb-4">
          Demandes d&apos;élévation indisponibles. Il faut une licence Intune EPM, la permission Graph déléguée{" "}
          <code>DeviceManagementConfiguration.ReadWrite.All</code> (consentement administrateur, <code>epm</code> dans <code>GRAPH_FEATURES</code>, puis reconnexion) et,
          pour le compte connecté, la permission Intune « Endpoint Privilege Management Elevation Requests ».
        </Notice>
      )}

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Input
          placeholder="Utilisateur, poste, fichier, éditeur..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-sm"
        />
        <div className="flex flex-wrap gap-2">
          <FilterChip id="pending" current={filter} onSelect={setFilter} label="En attente" count={count("pending")} />
          <FilterChip id="approved" current={filter} onSelect={setFilter} label="Approuvées" count={count("approved")} />
          <FilterChip id="denied" current={filter} onSelect={setFilter} label="Refusées" count={count("denied")} />
          <FilterChip id="other" current={filter} onSelect={setFilter} label="Expirées / révoquées" count={count("other")} />
          <FilterChip id="all" current={filter} onSelect={setFilter} label="Toutes" count={items.length} />
        </div>
      </div>

      <div className="rounded-md border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Demandée</TableHead>
              <TableHead>Utilisateur</TableHead>
              <TableHead>Poste</TableHead>
              <TableHead>Application</TableHead>
              <TableHead>Motif</TableHead>
              <TableHead>Statut</TableHead>
              <TableHead><span className="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <LoadingRow colSpan={7} label="Chargement des demandes d'élévation…" />
            ) : (
              rows.map(({ r, status }) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap text-xs" title={formatDateTime(r.requestCreatedDateTime)}>
                    {timeAgo(r.requestCreatedDateTime)}
                    {status === "pending" && r.requestExpiryDateTime && (
                      <div className="text-foreground/50">expire {timeAgo(r.requestExpiryDateTime)}</div>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">{r.requestedByUserPrincipalName ?? "—"}</TableCell>
                  <TableCell className="text-sm">{r.deviceName ?? "—"}</TableCell>
                  <TableCell className="text-sm">
                    <div className="font-medium">{r.applicationDetail?.fileName ?? "—"}</div>
                    <div className="text-xs text-foreground/50">
                      {r.applicationDetail?.publisherName ?? "Éditeur non identifié"}
                    </div>
                  </TableCell>
                  <TableCell className="max-w-xs text-xs text-foreground/70">
                    <span className="line-clamp-2" title={r.requestJustification ?? undefined}>{r.requestJustification ?? "—"}</span>
                  </TableCell>
                  <TableCell>
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${STATUS_BADGE[status] ?? "bg-foreground/5 text-foreground/60"}`}
                      title={
                        r.reviewCompletedByUserPrincipalName
                          ? `Par ${r.reviewCompletedByUserPrincipalName} le ${formatDateTime(r.reviewCompletedDateTime)}${r.reviewerJustification ? ` — ${r.reviewerJustification}` : ""}`
                          : undefined
                      }
                    >
                      {ELEVATION_STATUS_LABELS[status]}
                    </span>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    {status === "pending" && (
                      <>
                        <Button size="sm" variant="ghost" className="text-emerald-700 dark:text-emerald-400" onClick={() => ask(r, "approve")}>
                          <Check className="h-3.5 w-3.5 mr-1" />Approuver
                        </Button>
                        <Button size="sm" variant="ghost" className="text-red-600" onClick={() => ask(r, "deny")}>
                          <Ban className="h-3.5 w-3.5 mr-1" />Refuser
                        </Button>
                      </>
                    )}
                    {status === "approved" && (
                      <Button size="sm" variant="ghost" className="text-foreground/60" onClick={() => ask(r, "revoke")}>
                        <Undo2 className="h-3.5 w-3.5 mr-1" />Révoquer
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
            {!isLoading && rows.length === 0 && (
              <EmptyRow colSpan={7}>{filter === "pending" ? "Aucune demande en attente." : "Aucune demande."}</EmptyRow>
            )}
          </TableBody>
        </Table>
      </div>

      <ElevationDecisionDialog decision={decision} onClose={() => setDecision(null)} />
    </div>
  );
}
