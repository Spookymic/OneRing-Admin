"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Loader } from "@/components/ui/loader";
import { Notice } from "@/components/ui/notice";
import { ExportButton } from "@/components/ui/export-button";
import { EmptyRow } from "@/components/ui/table-state-rows";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SectionNotice } from "@/components/compliance/section-notice";
import { purviewQuery } from "@/hooks/use-compliance";
import { formatDate } from "@/lib/format";
import type { XlsxSheet } from "@/lib/xlsx";
import {
  PURVIEW_PORTAL_URL, RETENTION_ACTION_LABELS, RETENTION_BEHAVIOR_LABELS, RETENTION_TRIGGER_LABELS,
  formatRetention, labelOf, sectionData, sortSensitivityLabels,
} from "@/lib/compliance";

const yesNo = (v: boolean | null) => (v == null ? "" : v ? "Oui" : "Non");

function ActivePill({ active, yes = "Actif", no = "Inactif" }: { active: boolean | null; yes?: string; no?: string }) {
  if (active == null) return <span className="text-foreground/40">—</span>;
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
      active ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" : "bg-foreground/10 text-foreground/60"
    }`}>
      {active ? yes : no}
    </span>
  );
}

export function PurviewTab() {
  const { data, isLoading, error, refetch, isFetching } = useQuery(purviewQuery);
  const sensitivity = sectionData(data?.sensitivity);
  const sensitivityRows = useMemo(() => (sensitivity ? sortSensitivityLabels(sensitivity.items) : []), [sensitivity]);
  const retention = useMemo(
    () => [...(sectionData(data?.retention) ?? [])].sort((a, b) => a.displayName.localeCompare(b.displayName, "fr")),
    [data]
  );
  const retentionOk = data?.retention.status === "ok";

  const sheets = (): XlsxSheet[] => {
    const out: XlsxSheet[] = [];
    if (sensitivity) {
      out.push({
        name: "Étiquettes confidentialité",
        columns: [
          { header: "Étiquette", key: "name", width: 30 },
          { header: "Parent", key: "parent", width: 24 },
          { header: "Description", key: "description", width: 50 },
          { header: "Priorité", key: "priority", width: 10 },
          { header: "Active", key: "active", width: 8 },
          { header: "Protection", key: "protection", width: 11 },
          { header: "S'applique à", key: "scope", width: 30 },
        ],
        rows: sensitivityRows.map((l) => ({
          name: l.name, parent: l.parent ?? "", description: l.description ?? "", priority: l.priority ?? "",
          active: yesNo(l.active), protection: yesNo(l.hasProtection), scope: l.applicableTo ?? "",
        })),
      });
    }
    if (retentionOk) {
      out.push({
        name: "Étiquettes rétention",
        columns: [
          { header: "Étiquette", key: "name", width: 30 },
          { header: "Description (admin)", key: "admin", width: 40 },
          { header: "Description (utilisateurs)", key: "users", width: 40 },
          { header: "En usage", key: "inUse", width: 10 },
          { header: "Pendant la rétention", key: "behavior", width: 26 },
          { header: "Durée", key: "duration", width: 20 },
          { header: "Déclencheur", key: "trigger", width: 24 },
          { header: "En fin de durée", key: "action", width: 24 },
          { header: "Étiquette suivante", key: "next", width: 24 },
          { header: "Modifiée le", key: "modified", width: 14 },
        ],
        rows: retention.map((l) => ({
          name: l.displayName, admin: l.descriptionForAdmins ?? "", users: l.descriptionForUsers ?? "", inUse: yesNo(l.isInUse),
          behavior: labelOf(RETENTION_BEHAVIOR_LABELS, l.behaviorDuringRetentionPeriod), duration: formatRetention(l.retentionDays),
          trigger: labelOf(RETENTION_TRIGGER_LABELS, l.retentionTrigger), action: labelOf(RETENTION_ACTION_LABELS, l.actionAfterRetentionPeriod),
          next: l.labelToBeApplied ?? "", modified: formatDate(l.lastModifiedDateTime),
        })),
      });
    }
    return out;
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <p className="text-sm text-foreground/60">Étiquettes Microsoft Purview publiées dans le tenant (lecture seule).</p>
        <div className="flex items-center gap-2">
          <ExportButton fileBase="onering-purview" disabled={!sensitivity && !retentionOk} sheets={sheets} />
          <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 mr-1 ${isFetching ? "animate-spin" : ""}`} />Actualiser
          </Button>
        </div>
      </div>

      <Notice className="mb-4">
        Les <strong>stratégies de rétention</strong> et la <strong>protection contre la perte de données (DLP)</strong> n&apos;ont pas
        d&apos;API Microsoft Graph : elles ne sont consultables que dans le{" "}
        <a href={PURVIEW_PORTAL_URL} target="_blank" rel="noopener noreferrer" className="underline inline-flex items-center gap-0.5">
          portail Microsoft Purview<ExternalLink className="h-3 w-3" />
        </a>.
      </Notice>

      {error ? (
        <Notice variant="error">Erreur : {(error as Error).message}</Notice>
      ) : isLoading || !data ? (
        <div className="py-16"><Loader label="Lecture des étiquettes Purview…" /></div>
      ) : (
        <>
          <h3 className="text-lg font-semibold mb-1">Étiquettes de confidentialité</h3>
          <SectionNotice
            section={data.sensitivity}
            label="Étiquettes de confidentialité"
            permissions={["SensitivityLabel.Read", "InformationProtectionPolicy.Read"]}
            hint={<><code>SensitivityLabel.Read</code> donne toutes les étiquettes du tenant ; <code>InformationProtectionPolicy.Read</code> (déjà prévue par <code>compliance</code>) seulement celles publiées pour le compte connecté (API beta).</>}
          />
          {sensitivity && (
            <>
              {sensitivity.source === "user" && (
                <Notice compact className="mb-2">
                  API Graph <strong>beta</strong> : seules les étiquettes publiées pour le compte connecté sont listées. Pour toutes les
                  étiquettes du tenant, ajouter la permission <code>SensitivityLabel.Read</code> (API v1.0).
                </Notice>
              )}
              <div className="rounded-md border bg-card mb-8">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Étiquette</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead className="text-right">Priorité</TableHead>
                      <TableHead>État</TableHead>
                      <TableHead>Protection</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sensitivityRows.map((l) => (
                      <TableRow key={l.id}>
                        <TableCell>
                          <div className="flex items-center gap-2 font-medium">
                            {l.color && <span className="inline-block size-2.5 rounded-full border" style={{ backgroundColor: l.color }} aria-hidden />}
                            {l.name}
                          </div>
                          {l.parent && <div className="text-xs text-foreground/50">Sous-étiquette de {l.parent}</div>}
                        </TableCell>
                        <TableCell className="max-w-md text-xs text-foreground/70">
                          <span className="line-clamp-2" title={l.description ?? undefined}>{l.description || "—"}</span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{l.priority ?? "—"}</TableCell>
                        <TableCell><ActivePill active={l.active} /></TableCell>
                        <TableCell className="text-xs">{l.hasProtection == null ? "—" : l.hasProtection ? "Chiffrement / restrictions" : "Aucune"}</TableCell>
                      </TableRow>
                    ))}
                    {sensitivityRows.length === 0 && <EmptyRow colSpan={5}>Aucune étiquette de confidentialité.</EmptyRow>}
                  </TableBody>
                </Table>
              </div>
            </>
          )}

          <h3 className="text-lg font-semibold mb-1">Étiquettes de rétention</h3>
          <SectionNotice section={data.retention} label="Étiquettes de rétention" permissions={["RecordsManagement.Read.All"]} />
          {retentionOk && (
            <div className="rounded-md border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Étiquette</TableHead>
                    <TableHead>Pendant la rétention</TableHead>
                    <TableHead>Durée</TableHead>
                    <TableHead>Déclencheur</TableHead>
                    <TableHead>En fin de durée</TableHead>
                    <TableHead>Usage</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {retention.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="max-w-sm">
                        <div className="font-medium">{l.displayName}</div>
                        {(l.descriptionForAdmins || l.descriptionForUsers) && (
                          <div className="text-xs text-foreground/50 line-clamp-2" title={l.descriptionForAdmins ?? l.descriptionForUsers ?? undefined}>
                            {l.descriptionForAdmins || l.descriptionForUsers}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">{labelOf(RETENTION_BEHAVIOR_LABELS, l.behaviorDuringRetentionPeriod)}</TableCell>
                      <TableCell className="text-sm whitespace-nowrap">{formatRetention(l.retentionDays)}</TableCell>
                      <TableCell className="text-sm">{labelOf(RETENTION_TRIGGER_LABELS, l.retentionTrigger)}</TableCell>
                      <TableCell className="text-sm">
                        {labelOf(RETENTION_ACTION_LABELS, l.actionAfterRetentionPeriod)}
                        {l.labelToBeApplied && <div className="text-xs text-foreground/50">puis « {l.labelToBeApplied} »</div>}
                      </TableCell>
                      <TableCell><ActivePill active={l.isInUse} yes="En usage" no="Non utilisée" /></TableCell>
                    </TableRow>
                  ))}
                  {retention.length === 0 && <EmptyRow colSpan={6}>Aucune étiquette de rétention.</EmptyRow>}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
