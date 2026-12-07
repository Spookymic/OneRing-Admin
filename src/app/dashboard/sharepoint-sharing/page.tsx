"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2, Share2, Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import { FilterChip } from "@/components/ui/filter-chip";
import { Notice } from "@/components/ui/notice";
import { Loader } from "@/components/ui/loader";
import { ExportButton } from "@/components/ui/export-button";
import { ScanPanel } from "@/components/sharing/scan-panel";
import { SharesTable } from "@/components/sharing/shares-table";
import { RecipientsTable, SitesTable } from "@/components/sharing/group-tables";
import { sharingErrorMessage } from "@/components/sharing/share-badges";
import { sharingQuery } from "@/hooks/use-sharing";
import { formatDate } from "@/lib/format";
import {
  EXTERNAL_REASON_LABELS, SHARE_ISSUE_LABELS, granteeLabel, groupByRecipient, groupBySite, matchesShareFilter,
  shareMethodLabel, shareRightLabel, type ClassifiedShare, type ShareFilter,
} from "@/lib/sharing";

type View = "shares" | "recipients" | "sites";

const VIEWS: { id: View; label: string; icon: React.ReactNode }[] = [
  { id: "shares", label: "Partages", icon: <Share2 className="size-4" /> },
  { id: "recipients", label: "Avec qui", icon: <Users className="size-4" /> },
  { id: "sites", label: "Par site", icon: <Building2 className="size-4" /> },
];

const nf = new Intl.NumberFormat("fr-FR");

function Stat({ label, value, sub, tone, onClick }: { label: string; value: number; sub?: string; tone?: string; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className="rounded-md border bg-card p-4 text-left transition-colors hover:bg-foreground/5">
      <div className="text-xs text-foreground/50">{label}</div>
      <div className={`text-2xl font-bold ${value > 0 ? tone ?? "" : ""}`}>{nf.format(value)}</div>
      {sub && <div className="text-xs text-foreground/50">{sub}</div>}
    </button>
  );
}

const matchesSearch = (s: ClassifiedShare, words: string[]) => {
  if (words.length === 0) return true;
  const text = [s.itemName, s.itemPath, s.siteName, s.granteeName, s.granteeEmail, s.ownerName, s.sharedBy].join(" ").toLowerCase();
  return words.every((w) => text.includes(w));
};

/**
 * Partages externes SharePoint / OneDrive : ressources partagées, avec qui et comment, et partages
 * orphelins (destinataire ou propriétaire supprimé / désactivé). Lecture seule.
 */
export default function SharePointSharingPage() {
  const [view, setView] = useState<View>("shares");
  const [filter, setFilter] = useState<ShareFilter>("external");
  const [includeInternal, setIncludeInternal] = useState(false);
  const [search, setSearch] = useState("");
  const { data, isLoading, error } = useQuery(sharingQuery(includeInternal));

  const entries = useMemo(() => data?.entries ?? [], [data]);
  const q = search.trim().toLowerCase();
  const searched = useMemo(() => {
    const words = q.split(/\s+/).filter(Boolean);
    return entries.filter((s) => matchesSearch(s, words));
  }, [entries, q]);
  const shares = useMemo(() => searched.filter((s) => matchesShareFilter(s, filter)), [searched, filter]);
  const recipients = useMemo(() => groupByRecipient(searched), [searched]);
  const sites = useMemo(() => groupBySite(searched), [searched]);
  const count = (f: ShareFilter) => searched.filter((s) => matchesShareFilter(s, f)).length;
  const summary = data?.summary;

  const showFilter = (f: ShareFilter) => { setView("shares"); setFilter(f); };

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="text-2xl font-bold">Partages externes</h2>
          <p className="text-sm text-foreground/50 mt-0.5">
            Fichiers et dossiers SharePoint / OneDrive partagés : comment (lien ou accès direct), avec qui, jusqu&apos;à quand,
            et partages orphelins. Lecture seule.
          </p>
        </div>
        <ExportButton
          fileBase="onering-partages-externes"
          disabled={!data?.scan}
          sheets={() => [
            {
              name: "Partages",
              columns: [
                { header: "Site / OneDrive", key: "site", width: 30 },
                { header: "Propriétaire OneDrive", key: "owner", width: 24 },
                { header: "Bibliothèque", key: "drive", width: 18 },
                { header: "Chemin", key: "path", width: 50 },
                { header: "Type", key: "type", width: 10 },
                { header: "Partage", key: "method", width: 26 },
                { header: "Droit", key: "right", width: 16 },
                { header: "Destinataire", key: "grantee", width: 28 },
                { header: "E-mail", key: "email", width: 30 },
                { header: "Externe", key: "external", width: 18 },
                { header: "Expiration", key: "expires", width: 12 },
                { header: "Mot de passe", key: "password", width: 10 },
                { header: "Constats", key: "issues", width: 40 },
                { header: "Orphelin", key: "orphan", width: 10 },
                { header: "Lien", key: "url", width: 50 },
              ],
              rows: shares.map((s) => ({
                site: s.siteName,
                owner: s.ownerName ?? "",
                drive: s.driveName,
                path: s.itemPath,
                type: s.isFolder ? "Dossier" : "Fichier",
                method: shareMethodLabel(s),
                right: shareRightLabel(s),
                grantee: granteeLabel(s),
                email: s.granteeEmail ?? "",
                external: s.externalReason ? EXTERNAL_REASON_LABELS[s.externalReason] : "Non",
                expires: s.expiresAt ? formatDate(s.expiresAt) : "",
                password: s.hasPassword,
                issues: s.issues.map((i) => SHARE_ISSUE_LABELS[i]).join(", "),
                orphan: s.orphan,
                url: s.itemUrl ?? "",
              })),
            },
            {
              name: "Destinataires externes",
              columns: [
                { header: "Destinataire", key: "name", width: 28 },
                { header: "E-mail", key: "email", width: 30 },
                { header: "Domaine", key: "domain", width: 22 },
                { header: "Type", key: "reason", width: 18 },
                { header: "Ressources", key: "resources", width: 12 },
                { header: "Sites", key: "sites", width: 8 },
                { header: "En modification", key: "edit", width: 14 },
                { header: "Constats", key: "issues", width: 40 },
              ],
              rows: recipients.map((r) => ({
                name: r.name, email: r.email ?? "", domain: r.domain ?? "", reason: r.reason ? EXTERNAL_REASON_LABELS[r.reason] : "",
                resources: r.resources, sites: r.sites, edit: r.editRights, issues: r.issues.map((i) => SHARE_ISSUE_LABELS[i]).join(", "),
              })),
            },
            {
              name: "Sites",
              columns: [
                { header: "Site / OneDrive", key: "name", width: 32 },
                { header: "URL", key: "url", width: 50 },
                { header: "Partages", key: "shares", width: 10 },
                { header: "Externes", key: "external", width: 10 },
                { header: "Liens Tout le monde", key: "anonymous", width: 12 },
                { header: "Orphelins", key: "orphans", width: 10 },
              ],
              rows: sites.map((s) => ({ name: s.siteName, url: s.siteUrl, shares: s.shares, external: s.external, anonymous: s.anonymous, orphans: s.orphans })),
            },
          ]}
        />
      </div>

      <ScanPanel />

      {error && <Notice variant="error" className="mb-4">{sharingErrorMessage(error.message)}</Notice>}
      {data && !data.directoryChecked && (
        <Notice className="mb-4">Annuaire illisible : les destinataires et propriétaires supprimés ne sont pas détectés.</Notice>
      )}
      {isLoading && <Loader />}

      {data?.scan && summary && (
        <>
          <div className="grid grid-cols-2 gap-3 mb-4 md:grid-cols-3 xl:grid-cols-6">
            <Stat label="Partages externes" value={summary.external} sub={`${nf.format(summary.sitesWithExternal)} site(s) concerné(s)`} onClick={() => showFilter("external")} />
            <Stat label="Liens « Tout le monde »" value={summary.anonymous} sub="accès sans authentification" tone="text-amber-600" onClick={() => showFilter("anonymous")} />
            <Stat label="Destinataires externes" value={summary.externalRecipients} sub={`${nf.format(summary.externalDomains)} domaine(s)`} onClick={() => setView("recipients")} />
            <Stat label="Partages orphelins" value={summary.orphans} sub="destinataire ou propriétaire parti" tone="text-red-600" onClick={() => showFilter("orphans")} />
            <Stat label="Liens externes sans expiration" value={summary.noExpiry} tone="text-amber-600" onClick={() => showFilter("no_expiry")} />
            <Stat label="Partages relevés" value={summary.total} sub="explicites, internes compris" onClick={() => { setIncludeInternal(true); showFilter("all"); }} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex flex-wrap gap-1" role="tablist">
              {VIEWS.map(({ id, label, icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={view === id}
                  onClick={() => setView(id)}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    view === id ? "bg-primary text-white" : "text-foreground/60 hover:bg-foreground/5"
                  }`}
                >
                  {icon}{label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Input placeholder="Fichier, site, destinataire…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-64" />
              <label className="flex items-center gap-2 text-sm text-foreground/70">
                <input type="checkbox" checked={includeInternal} onChange={(e) => setIncludeInternal(e.target.checked)} className="h-4 w-4 accent-primary" />
                Inclure les partages internes
              </label>
            </div>
          </div>

          {view === "shares" && (
            <>
              <div className="flex flex-wrap gap-2 mb-3">
                <FilterChip id="external" current={filter} onSelect={setFilter} label="Externes" count={count("external")} />
                <FilterChip id="anonymous" current={filter} onSelect={setFilter} label="Liens « Tout le monde »" count={count("anonymous")} />
                <FilterChip id="orphans" current={filter} onSelect={setFilter} label="Orphelins" count={count("orphans")} />
                <FilterChip id="no_expiry" current={filter} onSelect={setFilter} label="Sans expiration" count={count("no_expiry")} />
                <FilterChip id="external_edit" current={filter} onSelect={setFilter} label="Modification externe" count={count("external_edit")} />
                <FilterChip id="all" current={filter} onSelect={setFilter} label={includeInternal ? "Tous" : "Tous (externes et à problème)"} count={searched.length} />
              </div>
              <SharesTable shares={shares} />
            </>
          )}
          {view === "recipients" && <RecipientsTable rows={recipients} />}
          {view === "sites" && <SitesTable rows={sites} />}

          <p className="mt-4 text-xs text-foreground/40">
            Orphelin : destinataire supprimé ou désactivé dans Entra, ou OneDrive dont le propriétaire a été supprimé ou
            désactivé — le partage reste actif sans personne pour le gérer. « Externe SharePoint » : destinataire invité
            hors Entra (non gouvernable par l&apos;annuaire). Les groupes SharePoint du site ne sont pas comptés comme des partages.
          </p>
        </>
      )}
    </div>
  );
}
