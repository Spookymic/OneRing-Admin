"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader } from "@/components/ui/loader";
import { Notice } from "@/components/ui/notice";
import { FilterChip } from "@/components/ui/filter-chip";
import { SortableHead } from "@/components/ui/sortable-head";
import { ExportButton } from "@/components/ui/export-button";
import { EmptyRow } from "@/components/ui/table-state-rows";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SectionNotice } from "@/components/compliance/section-notice";
import { complianceDevicesQuery } from "@/hooks/use-compliance";
import { formatDateTime, timeAgo } from "@/lib/format";
import { useSort } from "@/lib/use-sort";
import type { XlsxSheet } from "@/lib/xlsx";
import {
  BUCKET_LABELS, STALE_SYNC_DAYS, complianceBucket, complianceByOs, complianceStateLabel, failedSettings,
  nonCompliantDevices, osLabel, percent, policyPlatform, sectionData, sortPolicies, staleDevices,
  type BucketCounts, type ComplianceBucket, type ComplianceDevice, type CompliancePolicy, type FailedSetting,
} from "@/lib/compliance";

const BUCKET_BADGE: Record<ComplianceBucket, string> = {
  compliant: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  noncompliant: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  grace: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  unknown: "bg-foreground/5 text-foreground/60",
};

const BUCKET_BAR: Record<ComplianceBucket, string> = {
  compliant: "bg-emerald-500",
  noncompliant: "bg-red-500",
  grace: "bg-amber-400",
  unknown: "bg-foreground/20",
};

const BUCKETS: ComplianceBucket[] = ["compliant", "noncompliant", "grace", "unknown"];

type DeviceList = "noncompliant" | "stale";
type DeviceCol = "name" | "user" | "os" | "state" | "sync";

const deviceSortValue = (d: ComplianceDevice, col: DeviceCol) =>
  col === "name" ? d.deviceName
  : col === "user" ? d.userPrincipalName
  : col === "os" ? `${osLabel(d.operatingSystem)} ${d.osVersion ?? ""}`
  : col === "state" ? complianceStateLabel(d.complianceState)
  : d.lastSyncDateTime ? new Date(d.lastSyncDateTime).getTime() : 0;

function StateBadge({ state }: { state: string | null }) {
  const bucket = complianceBucket(state);
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${BUCKET_BADGE[bucket]}`}>
      {complianceStateLabel(state)}
    </span>
  );
}

function Distribution({ counts }: { counts: BucketCounts }) {
  return (
    <div className="flex h-2 w-full min-w-24 overflow-hidden rounded-full bg-foreground/5" aria-hidden>
      {BUCKETS.map((b) => counts[b] > 0 && (
        <div key={b} className={BUCKET_BAR[b]} style={{ width: `${percent(counts[b], counts.total)}%` }} />
      ))}
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: number | string; sub?: string; tone?: string }) {
  return (
    <div className="rounded-md border bg-card p-4">
      <div className="text-xs text-foreground/50">{label}</div>
      <div className={`text-2xl font-bold ${tone ?? ""}`}>{value}</div>
      {sub && <div className="text-xs text-foreground/50">{sub}</div>}
    </div>
  );
}

function DevicesSection({ devices }: { devices: ComplianceDevice[] }) {
  const [list, setList] = useState<DeviceList>("noncompliant");
  const [search, setSearch] = useState("");
  const { total, byOs } = useMemo(() => complianceByOs(devices), [devices]);
  const nonCompliant = useMemo(() => nonCompliantDevices(devices), [devices]);
  const stale = useMemo(() => staleDevices(devices), [devices]);

  const q = search.trim().toLowerCase();
  const rows = useMemo(
    () => (list === "noncompliant" ? nonCompliant : stale).filter((d) =>
      !q || [d.deviceName, d.userPrincipalName, d.operatingSystem].some((v) => (v ?? "").toLowerCase().includes(q))),
    [list, nonCompliant, stale, q]
  );
  const { sorted, col, dir, toggle } = useSort<ComplianceDevice, DeviceCol>(rows, deviceSortValue);

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
        <Stat label="Postes gérés" value={total.total} />
        <Stat label="Conformes" value={total.compliant} sub={`${percent(total.compliant, total.total)} %`} tone="text-emerald-700 dark:text-emerald-400" />
        <Stat label="Non conformes" value={total.noncompliant} sub="y compris conflits et erreurs" tone="text-red-600" />
        <Stat label="Période de grâce" value={total.grace} tone="text-amber-600" />
        <Stat label="Inconnus" value={total.unknown} sub={`Sans synchro > ${STALE_SYNC_DAYS} j : ${stale.length}`} />
      </div>

      <h3 className="text-lg font-semibold mb-2">Répartition par système</h3>
      <div className="rounded-md border bg-card mb-6">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Système</TableHead>
              {BUCKETS.map((b) => <TableHead key={b} className="text-right">{BUCKET_LABELS[b]}</TableHead>)}
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="w-48">Conformité</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {byOs.map(({ os, counts }) => (
              <TableRow key={os}>
                <TableCell className="font-medium">{os}</TableCell>
                {BUCKETS.map((b) => <TableCell key={b} className="text-right tabular-nums">{counts[b] || "—"}</TableCell>)}
                <TableCell className="text-right tabular-nums font-medium">{counts.total}</TableCell>
                <TableCell title={`${percent(counts.compliant, counts.total)} % conformes`}><Distribution counts={counts} /></TableCell>
              </TableRow>
            ))}
            {byOs.length === 0 && <EmptyRow colSpan={7}>Aucun poste géré par Intune.</EmptyRow>}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-3">
        <div className="flex flex-wrap gap-2">
          <FilterChip id="noncompliant" current={list} onSelect={setList} label="Non conformes et en grâce" count={nonCompliant.length} />
          <FilterChip id="stale" current={list} onSelect={setList} label={`Sans synchro depuis ${STALE_SYNC_DAYS} jours`} count={stale.length} />
        </div>
        <Input placeholder="Poste, utilisateur, système..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
      </div>
      <div className="rounded-md border bg-card mb-8">
        <Table>
          <TableHeader>
            <TableRow>
              <SortableHead label="Poste" col="name" activeCol={col} dir={dir} onToggle={toggle} />
              <SortableHead label="Utilisateur" col="user" activeCol={col} dir={dir} onToggle={toggle} />
              <SortableHead label="Système" col="os" activeCol={col} dir={dir} onToggle={toggle} />
              <SortableHead label="État" col="state" activeCol={col} dir={dir} onToggle={toggle} />
              <SortableHead label="Dernière synchro" col="sync" activeCol={col} dir={dir} onToggle={toggle} />
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((d) => (
              <TableRow key={d.id}>
                <TableCell className="font-medium">{d.deviceName}</TableCell>
                <TableCell className="text-sm">{d.userPrincipalName || "—"}</TableCell>
                <TableCell className="text-sm">{osLabel(d.operatingSystem)} <span className="text-xs text-foreground/50">{d.osVersion}</span></TableCell>
                <TableCell><StateBadge state={d.complianceState} /></TableCell>
                <TableCell className="text-xs whitespace-nowrap" title={formatDateTime(d.lastSyncDateTime)}>{timeAgo(d.lastSyncDateTime, "Jamais")}</TableCell>
              </TableRow>
            ))}
            {sorted.length === 0 && (
              <EmptyRow colSpan={5}>{list === "noncompliant" ? "Aucun poste non conforme." : "Tous les postes se sont synchronisés récemment."}</EmptyRow>
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

const count = (v: number | null | undefined) => (v ? v : "—");

function PoliciesSection({ policies, failed }: { policies: CompliancePolicy[]; failed: FailedSetting[] }) {
  const missingOverview = policies.some((p) => !p.overview);
  return (
    <>
      <h3 className="text-lg font-semibold mb-1">Stratégies de conformité</h3>
      <p className="text-xs text-foreground/50 mb-2">
        État des postes par stratégie (vue d&apos;ensemble Intune, API Graph <strong>beta</strong> pour le compteur de conflits).
      </p>
      {missingOverview && (
        <Notice compact className="mb-2">L&apos;état des postes n&apos;a pas pu être lu pour certaines stratégies (« — »).</Notice>
      )}
      <div className="rounded-md border bg-card mb-6">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Stratégie</TableHead>
              <TableHead>Plateforme</TableHead>
              <TableHead className="text-right">Succès</TableHead>
              <TableHead className="text-right">Non conformes</TableHead>
              <TableHead className="text-right">Erreur</TableHead>
              <TableHead className="text-right">Conflit</TableHead>
              <TableHead className="text-right">Non applicable</TableHead>
              <TableHead>Mise à jour</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {policies.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="max-w-72">
                  <div className="font-medium">{p.displayName}</div>
                  {p.description && <div className="text-xs text-foreground/50 line-clamp-1" title={p.description}>{p.description}</div>}
                </TableCell>
                <TableCell className="text-sm whitespace-nowrap">{policyPlatform(p.odataType)}</TableCell>
                {p.overview ? (
                  <>
                    <TableCell className="text-right tabular-nums text-emerald-700 dark:text-emerald-400">{count(p.overview.successCount)}</TableCell>
                    <TableCell className="text-right tabular-nums text-red-600">{count(p.overview.failedCount)}</TableCell>
                    <TableCell className="text-right tabular-nums text-red-600">{count(p.overview.errorCount)}</TableCell>
                    <TableCell className="text-right tabular-nums text-amber-600">{count(p.overview.conflictCount)}</TableCell>
                    <TableCell className="text-right tabular-nums text-foreground/60">{count(p.overview.notApplicableCount)}</TableCell>
                    <TableCell className="text-xs whitespace-nowrap" title={formatDateTime(p.overview.lastUpdateDateTime)}>{timeAgo(p.overview.lastUpdateDateTime, "—")}</TableCell>
                  </>
                ) : (
                  <TableCell colSpan={6} className="text-xs text-foreground/40">—</TableCell>
                )}
              </TableRow>
            ))}
            {policies.length === 0 && <EmptyRow colSpan={8}>Aucune stratégie de conformité.</EmptyRow>}
          </TableBody>
        </Table>
      </div>

      <h3 className="text-lg font-semibold mb-1">Paramètres en échec</h3>
      <p className="text-xs text-foreground/50 mb-2">
        Paramètres de stratégie pour lesquels au moins un poste est non conforme, en erreur ou en conflit.
      </p>
      <div className="rounded-md border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Paramètre</TableHead>
              <TableHead>Stratégie</TableHead>
              <TableHead className="text-right">Non conformes</TableHead>
              <TableHead className="text-right">Erreur</TableHead>
              <TableHead className="text-right">Conflit</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {failed.map((s) => (
              <TableRow key={`${s.policyId}-${s.settingName}`}>
                <TableCell className="font-medium" title={s.settingName}>{s.setting}</TableCell>
                <TableCell className="text-sm">{s.policyName}</TableCell>
                <TableCell className="text-right tabular-nums text-red-600">{count(s.nonCompliant)}</TableCell>
                <TableCell className="text-right tabular-nums text-red-600">{count(s.error)}</TableCell>
                <TableCell className="text-right tabular-nums text-amber-600">{count(s.conflict)}</TableCell>
              </TableRow>
            ))}
            {failed.length === 0 && (
              <EmptyRow colSpan={5}>
                {policies.some((p) => p.settings === null) ? "Détail par paramètre indisponible." : "Aucun paramètre en échec."}
              </EmptyRow>
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

export function DevicesTab() {
  const { data, isLoading, error, refetch, isFetching } = useQuery(complianceDevicesQuery);
  const devices = sectionData(data?.devices);
  const policies = useMemo(() => { const p = sectionData(data?.policies); return p ? sortPolicies(p) : null; }, [data]);
  const failed = useMemo(() => (policies ? failedSettings(policies) : []), [policies]);

  const sheets = (): XlsxSheet[] => {
    const out: XlsxSheet[] = [];
    if (devices) {
      const deviceRow = (d: ComplianceDevice) => ({
        name: d.deviceName, user: d.userPrincipalName ?? "", os: osLabel(d.operatingSystem), version: d.osVersion ?? "",
        state: complianceStateLabel(d.complianceState), bucket: BUCKET_LABELS[complianceBucket(d.complianceState)],
        sync: formatDateTime(d.lastSyncDateTime),
      });
      const columns = [
        { header: "Poste", key: "name", width: 26 },
        { header: "Utilisateur", key: "user", width: 34 },
        { header: "Système", key: "os", width: 14 },
        { header: "Version", key: "version", width: 18 },
        { header: "État Intune", key: "state", width: 18 },
        { header: "Catégorie", key: "bucket", width: 16 },
        { header: "Dernière synchro", key: "sync", width: 18 },
      ];
      const { byOs } = complianceByOs(devices);
      out.push(
        {
          name: "Répartition",
          columns: [
            { header: "Système", key: "os", width: 18 },
            ...BUCKETS.map((b) => ({ header: BUCKET_LABELS[b], key: b, width: 16 })),
            { header: "Total", key: "total", width: 10 },
          ],
          rows: byOs.map(({ os, counts }) => ({ os, ...counts })),
        },
        { name: "Non conformes", columns, rows: nonCompliantDevices(devices).map(deviceRow) },
        { name: `Sans synchro ${STALE_SYNC_DAYS} j`, columns, rows: staleDevices(devices).map(deviceRow) },
        { name: "Tous les postes", columns, rows: devices.map(deviceRow) },
      );
    }
    if (policies) {
      out.push(
        {
          name: "Stratégies",
          columns: [
            { header: "Stratégie", key: "name", width: 36 },
            { header: "Plateforme", key: "platform", width: 22 },
            { header: "Succès", key: "success", width: 10 },
            { header: "Non conformes", key: "failed", width: 14 },
            { header: "Erreur", key: "error", width: 10 },
            { header: "Conflit", key: "conflict", width: 10 },
            { header: "Non applicable", key: "na", width: 14 },
            { header: "Mise à jour", key: "updated", width: 18 },
          ],
          rows: policies.map((p) => ({
            name: p.displayName, platform: policyPlatform(p.odataType),
            success: p.overview?.successCount ?? "", failed: p.overview?.failedCount ?? "", error: p.overview?.errorCount ?? "",
            conflict: p.overview?.conflictCount ?? "", na: p.overview?.notApplicableCount ?? "",
            updated: formatDateTime(p.overview?.lastUpdateDateTime),
          })),
        },
        {
          name: "Paramètres en échec",
          columns: [
            { header: "Paramètre", key: "setting", width: 40 },
            { header: "Stratégie", key: "policy", width: 36 },
            { header: "Non conformes", key: "nc", width: 14 },
            { header: "Erreur", key: "error", width: 10 },
            { header: "Conflit", key: "conflict", width: 10 },
          ],
          rows: failed.map((s) => ({ setting: s.settingName, policy: s.policyName, nc: s.nonCompliant, error: s.error, conflict: s.conflict })),
        },
      );
    }
    return out;
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <p className="text-sm text-foreground/60">Conformité des postes gérés par Intune et état des stratégies de conformité.</p>
        <div className="flex items-center gap-2">
          <ExportButton fileBase="onering-conformite-postes" disabled={!devices && !policies} sheets={sheets} />
          <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 mr-1 ${isFetching ? "animate-spin" : ""}`} />Actualiser
          </Button>
        </div>
      </div>

      {error ? (
        <Notice variant="error">Erreur : {(error as Error).message}</Notice>
      ) : isLoading || !data ? (
        <div className="py-16"><Loader label="Analyse de la conformité des postes…" /></div>
      ) : (
        <>
          <SectionNotice
            section={data.devices}
            label="Postes gérés Intune"
            hint={<>Le compte connecté doit avoir un rôle Intune permettant de lire les appareils (Administrateur Intune, Lecteur général…) et le tenant une licence Intune. La permission <code>DeviceManagementManagedDevices.ReadWrite.All</code> est déjà demandée.</>}
          />
          {devices && <DevicesSection devices={devices} />}
          <SectionNotice
            section={data.policies}
            label="Stratégies de conformité"
            permissions={["DeviceManagementConfiguration.Read.All"]}
          />
          {policies && <PoliciesSection policies={policies} failed={failed} />}
        </>
      )}
    </div>
  );
}
