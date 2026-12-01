"use client";

import { groupsQuery, skusQuery, usersQuery } from "@/hooks/use-directory";
import { errorMessage } from "@/lib/api-error";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader } from "@/components/ui/loader";
import { FileSpreadsheet, Inbox, Users2, UserSquare, Crown, Shield, Search, Check, CheckCheck, X, ShieldCheck, UserCog, Eye } from "lucide-react";
import { ReportPreview } from "@/components/reports/report-preview";
import { format } from "date-fns";
import { apiFetch } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { downloadXlsx } from "@/lib/xlsx";
import { useAdminSettings } from "@/lib/admin-settings";
import type { M365User } from "@/services/graph/users";
import type { GroupType } from "@/services/graph/groups";
import { mfaReportQuery, adminReportQuery } from "@/hooks/use-identity-reports";
import { GROUP_TYPE_SHORT } from "@/lib/group-kinds";
import type { ReportWorkbook } from "@/lib/reports/common";
import {
  buildMembersReport, buildOwnersReport, buildUserGroupsReport, buildUsersLicensesReport,
  type MembersEntity, type OwnersEntity, type UserGroupsEntity,
} from "@/lib/reports/directory";
import { buildMfaReport } from "@/lib/reports/mfa";
import { buildAdminsReport } from "@/lib/reports/admins";

type ReportId =
  | "dl-members" | "group-members" | "user-groups" | "group-owners" | "users-licenses"
  | "mfa-status" | "admin-accounts";
/** "tenant" : rapport sans sélection, couvrant tout le tenant et chargé à la génération. */
type PickKind = "groups" | "users" | "all-groups" | "all-users" | "tenant";

interface ReportDef {
  id: ReportId;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  pick: PickKind;
  groupTypes?: GroupType[]; // filtre du sélecteur de groupes
}

const REPORTS: ReportDef[] = [
  {
    id: "dl-members",
    title: "Membres de listes de distribution",
    description: "Sélectionnez une ou plusieurs listes de distribution : export de tous leurs membres, avec le statut actif / désactivé des comptes.",
    icon: Inbox,
    pick: "groups",
    groupTypes: ["distribution"],
  },
  {
    id: "group-members",
    title: "Membres de groupes",
    description: "Sélectionnez des groupes (Microsoft 365 / Sécurité) : export de tous leurs membres, avec le statut actif / désactivé des comptes.",
    icon: Users2,
    pick: "groups",
    groupTypes: ["unified", "security", "sharedMailbox"],
  },
  {
    id: "user-groups",
    title: "Groupes par utilisateur",
    description: "Sélectionnez des utilisateurs : export de tous les groupes dont ils sont membres, avec le statut actif / désactivé du compte.",
    icon: UserSquare,
    pick: "users",
  },
  {
    id: "group-owners",
    title: "Propriétaires de groupes / DL",
    description: "Export de tous les groupes et listes de distribution avec leurs propriétaires et le statut actif / désactivé de leur compte.",
    icon: Crown,
    pick: "all-groups",
  },
  {
    id: "users-licenses",
    title: "Utilisateurs & licences",
    description: "Export de tous les comptes avec type, statut, département et licences assignées.",
    icon: Shield,
    pick: "all-users",
  },
  {
    id: "mfa-status",
    title: "État MFA des comptes",
    description: "Liste des comptes avec MFA actif / inactif, méthodes enregistrées et méthode par défaut. Comparatif internes / invités et feuilles dédiées aux comptes sans MFA de chaque origine.",
    icon: ShieldCheck,
    pick: "tenant",
  },
  {
    id: "admin-accounts",
    title: "Comptes administrateurs",
    description: "Comptes détenant un rôle Entra (attributions actives et éligibles PIM, y compris via groupe), avec rôles critiques, statut du compte et état MFA.",
    icon: UserCog,
    pick: "tenant",
  },
];

export default function ReportsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { settings } = useAdminSettings();
  // Lien direct depuis le tableau de bord : /dashboard/reports?report=<id>
  const reportParam = useSearchParams().get("report");
  const [selected, setSelected] = useState<ReportId | null>(
    REPORTS.some((r) => r.id === reportParam) ? (reportParam as ReportId) : null
  );
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [generating, setGenerating] = useState(false);
  /** Rapport affiché dans la fenêtre (même classeur que l'export Excel). */
  const [preview, setPreview] = useState<ReportWorkbook | null>(null);
  const [downloading, setDownloading] = useState(false);

  const report = REPORTS.find((r) => r.id === selected) ?? null;

  const { data: groups, isLoading: groupsLoading } = useQuery({
    ...groupsQuery,
    enabled: !!report && (report.pick === "groups" || report.pick === "all-groups"),
    staleTime: 5 * 60 * 1000,
  });

  const { data: users, isLoading: usersLoading } = useQuery({
    ...usersQuery,
    enabled: !!report && (report.pick === "users" || report.pick === "all-users"),
    staleTime: 5 * 60 * 1000,
  });

  const { data: skus } = useQuery({
    ...skusQuery,
    enabled: !!report && report.id === "users-licenses",
    staleTime: 5 * 60 * 1000,
  });

  // Options du sélecteur (groupes filtrés par type, ou utilisateurs)
  const pickOptions = useMemo(() => {
    if (!report) return [];
    if (report.pick === "groups" && groups) {
      return groups
        .filter((g) => !report.groupTypes || report.groupTypes.includes(g.type))
        .map((g) => ({ id: g.id, label: g.displayName, sub: g.mail ?? GROUP_TYPE_SHORT[g.type] }));
    }
    if (report.pick === "users" && users) {
      return users.map((u) => ({ id: u.id, label: u.displayName, sub: u.userPrincipalName }));
    }
    return [];
  }, [report, groups, users]);

  const filteredOptions = useMemo(() => {
    const q = search.toLowerCase();
    return pickOptions.filter((o) => o.label.toLowerCase().includes(q) || (o.sub ?? "").toLowerCase().includes(q));
  }, [pickOptions, search]);

  const needsPicker = report?.pick === "groups" || report?.pick === "users";
  const pickerLoading = report?.pick === "groups" ? groupsLoading : usersLoading;

  function selectReport(id: ReportId) {
    setSelected(id);
    setPicked(new Set());
    setSearch("");
    setPreview(null);
  }

  function togglePick(id: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAllFiltered() {
    setPicked((prev) => {
      const next = new Set(prev);
      filteredOptions.forEach((o) => next.add(o.id));
      return next;
    });
  }

  const dl = (base: string) => `${base}-${format(new Date(), "yyyy-MM-dd")}`;

  /** Liste des comptes (cache partagé, chargée si besoin) : statut actif/désactivé et type de compte. */
  async function getUsers(): Promise<M365User[]> {
    return users ?? (await queryClient.ensureQueryData(usersQuery));
  }

  /** Appel POST JSON d'une route /api/reports/*. */
  function postReport<T>(path: string, payload: unknown): Promise<T> {
    return apiFetch<T>(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  }

  async function download(wb: ReportWorkbook) {
    setDownloading(true);
    try {
      await downloadXlsx(dl(wb.baseName), wb.sheets);
      toast({ title: "Rapport généré", description: wb.summary });
    } finally {
      setDownloading(false);
    }
  }

  /** Construit le classeur du rapport sélectionné (null si indisponible). */
  async function build(id: ReportId): Promise<ReportWorkbook | null> {
    switch (id) {
      case "dl-members":
      case "group-members":
        return buildMembers(id);
      case "user-groups":
        return buildUserGroups();
      case "group-owners":
        return buildOwners();
      case "users-licenses":
        return buildUsersLicensesReport(users ?? [], skus ?? [], settings);
      case "mfa-status":
        return buildMfa();
      case "admin-accounts":
        return buildAdmins();
    }
  }

  /** « Afficher » : aperçu dans la fenêtre ; « Exporter » : téléchargement Excel direct. */
  async function generate(mode: "view" | "download") {
    if (!report) return;
    setGenerating(true);
    try {
      const wb = await build(report.id);
      if (!wb) return;
      if (mode === "view") setPreview(wb);
      else await download(wb);
    } catch (e) {
      toast({ title: "Erreur", description: errorMessage(e) || "Génération impossible", variant: "destructive" });
    } finally {
      setGenerating(false);
    }
  }

  // ── Membres de groupes / DL ────────────────────────────────────────
  async function buildMembers(id: "dl-members" | "group-members") {
    const chosen = pickOptions.filter((o) => picked.has(o.id));
    const groupById = new Map((groups ?? []).map((g) => [g.id, g]));
    const payload = {
      entities: chosen.map((o) => {
        const g = groupById.get(o.id);
        return { id: o.id, name: o.label, type: g ? GROUP_TYPE_SHORT[g.type] : "" };
      }),
    };
    const [{ entities }, list] = await Promise.all([
      postReport<{ entities: MembersEntity[] }>("/api/reports/members", payload),
      getUsers(),
    ]);
    return buildMembersReport(id === "dl-members" ? "distribution" : "groups", entities, list);
  }

  // ── Groupes par utilisateur ────────────────────────────────────────
  async function buildUserGroups() {
    const chosen = pickOptions.filter((o) => picked.has(o.id));
    const payload = { users: chosen.map((o) => ({ id: o.id, name: o.label, upn: o.sub ?? "" })) };
    const [{ entities }, list] = await Promise.all([
      postReport<{ entities: UserGroupsEntity[] }>("/api/reports/user-groups", payload),
      getUsers(),
    ]);
    return buildUserGroupsReport(entities, list);
  }

  // ── Propriétaires (tous les groupes/DL) ────────────────────────────
  async function buildOwners() {
    const all = groups ?? [];
    const payload = { entities: all.map((g) => ({ id: g.id, name: g.displayName, type: GROUP_TYPE_SHORT[g.type] })) };
    const [{ entities }, list] = await Promise.all([
      postReport<{ entities: OwnersEntity[] }>("/api/reports/owners", payload),
      getUsers(),
    ]);
    return buildOwnersReport(entities, list);
  }

  // ── État MFA ───────────────────────────────────────────────────────
  async function buildMfa(): Promise<ReportWorkbook | null> {
    const [mfa, list, admins] = await Promise.all([
      queryClient.fetchQuery(mfaReportQuery),
      getUsers(),
      // Colonne « Administrateur » : best-effort, le rapport reste utile sans elle
      queryClient.fetchQuery(adminReportQuery).catch(() => null),
    ]);
    if (!mfa.supported) {
      toast({ title: "État MFA indisponible", description: mfa.reason, variant: "destructive" });
      return null;
    }
    return buildMfaReport({ mfa, users: list, admins, patterns: settings });
  }

  // ── Comptes administrateurs ────────────────────────────────────────
  async function buildAdmins() {
    const [admins, mfa] = await Promise.all([
      queryClient.fetchQuery(adminReportQuery),
      // Colonne « MFA » : best-effort
      queryClient.fetchQuery(mfaReportQuery).catch(() => null),
    ]);
    return buildAdminsReport(admins, mfa);
  }

  // Bouton de génération : activable ?
  const canGenerate =
    !!report &&
    !generating &&
    (report.pick === "tenant"
      ? true
      : needsPicker
        ? picked.size > 0
        : report.pick === "all-groups"
          ? !!groups && groups.length > 0
          : !!users && users.length > 0);

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-bold">Rapports</h2>
        <p className="text-sm text-foreground/50 mt-0.5">
          Consultez les rapports directement dans la fenêtre ou exportez-les en Excel. Chaque rapport produit une
          feuille <strong>consolidée</strong> plus une feuille par entité sélectionnée.
        </p>
      </div>

      {/* Catalogue */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 mb-6">
        {REPORTS.map((r) => {
          const Icon = r.icon;
          const active = selected === r.id;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => selectReport(r.id)}
              className={`text-left rounded-lg border p-4 transition-colors ${
                active ? "border-primary bg-primary/5 ring-1 ring-primary" : "bg-card hover:bg-foreground/5"
              }`}
            >
              <div className="flex items-center gap-2 mb-1.5">
                <Icon className="h-4 w-4 text-primary shrink-0" />
                <span className="font-medium text-sm">{r.title}</span>
                {active && <Check className="h-3.5 w-3.5 text-primary ml-auto" />}
              </div>
              <p className="text-xs text-foreground/50 leading-relaxed">{r.description}</p>
            </button>
          );
        })}
      </div>

      {/* Configuration */}
      {report && (
        <div className="rounded-lg border bg-card p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h3 className="font-medium text-sm flex items-center gap-2">
              <report.icon className="h-4 w-4 text-primary" />
              {report.title}
            </h3>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => generate("view")} disabled={!canGenerate}>
                <Eye className="h-4 w-4 mr-1" />
                {generating ? "Génération…" : "Afficher"}
              </Button>
              <Button onClick={() => generate("download")} disabled={!canGenerate}>
                <FileSpreadsheet className="h-4 w-4 mr-1" />
                Exporter
              </Button>
            </div>
          </div>

          {needsPicker ? (
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-foreground/30" />
                  <Input
                    placeholder={report.pick === "users" ? "Rechercher un utilisateur…" : "Rechercher…"}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-8"
                  />
                </div>
                <Button size="sm" variant="outline" onClick={selectAllFiltered} disabled={filteredOptions.length === 0}>
                  <CheckCheck className="h-4 w-4 mr-1" />
                  Tout sélectionner{search ? " (filtré)" : ""}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPicked(new Set())} disabled={picked.size === 0}>
                  <X className="h-4 w-4 mr-1" />
                  Effacer
                </Button>
                <Badge variant="secondary" className="self-center">{picked.size} sélectionné(s)</Badge>
              </div>

              {pickerLoading ? (
                <div className="py-12"><Loader label="Chargement…" /></div>
              ) : (
                <div className="max-h-80 overflow-y-auto rounded-md border divide-y">
                  {filteredOptions.length === 0 ? (
                    <p className="text-sm text-foreground/40 text-center py-8">Aucun élément.</p>
                  ) : (
                    filteredOptions.slice(0, 500).map((o) => {
                      const on = picked.has(o.id);
                      return (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => togglePick(o.id)}
                          className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-foreground/5"
                        >
                          <span className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 ${on ? "bg-primary border-primary" : "border-foreground/30"}`}>
                            {on && <Check className="h-3 w-3 text-white" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-medium truncate">{o.label}</span>
                            {o.sub && <span className="block text-xs text-foreground/40 truncate">{o.sub}</span>}
                          </span>
                        </button>
                      );
                    })
                  )}
                  {filteredOptions.length > 500 && (
                    <p className="text-xs text-foreground/40 text-center py-2">
                      {filteredOptions.length - 500} éléments supplémentaires masqués — affinez la recherche.
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-foreground/60">
              {report.pick === "tenant"
                ? "Ce rapport couvre tout le tenant ; les données sont lues dans Microsoft Entra à la génération."
                : report.pick === "all-groups"
                  ? `Ce rapport couvre tous les groupes et listes de distribution${groups ? ` (${groups.length})` : ""}.`
                  : `Ce rapport couvre tous les comptes utilisateurs${users ? ` (${users.length})` : ""}.`}
              {" "}Cliquez sur « Afficher » pour consulter les données ici, ou « Exporter » pour le fichier Excel.
            </p>
          )}
        </div>
      )}

      {report && preview && (
        <ReportPreview
          workbook={preview}
          downloading={downloading}
          onDownload={() => download(preview)}
          onClose={() => setPreview(null)}
        />
      )}

      {!report && (
        <p className="text-sm text-foreground/40">Sélectionnez un rapport ci-dessus pour le configurer.</p>
      )}
    </div>
  );
}
