/**
 * Écran Conformité (lecture seule) : types partagés client / serveur et logique pure
 * (agrégations, états, tris), sans dépendance serveur.
 *
 * Sources Graph (voir `src/services/graph/compliance-*.ts`) :
 * - Postes : `managedDevices` (v1.0), stratégies de conformité (v1.0), `deviceStatusOverview` (beta,
 *   pour le compteur de conflits absent de la v1.0), `deviceSettingStateSummaries` (v1.0).
 * - Secure Score : `secureScores` et `secureScoreControlProfiles` (v1.0).
 * - Purview : étiquettes de confidentialité (v1.0 `dataSecurityAndGovernance`, repli beta
 *   `/me/security/informationProtection`), étiquettes de rétention (v1.0).
 */

import { errorMessage, graphStatus } from "@/lib/api-error";

// ── Sections best-effort ────────────────────────────────────────────

/**
 * Résultat d'une section indépendante : `forbidden` = permission, rôle ou licence manquant
 * (Graph 401/403) ; `error` = autre échec. Une section en échec n'empêche pas les autres.
 */
export type Section<T> =
  | { status: "ok"; data: T }
  | { status: "forbidden"; message?: string }
  | { status: "error"; message: string };

export const sectionData = <T>(s: Section<T> | undefined): T | null => (s?.status === "ok" ? s.data : null);

/** Exécute une lecture Graph et convertit son échec en section (401/403 → `forbidden`). */
export async function toSection<T>(load: () => Promise<T>): Promise<Section<T>> {
  try {
    return { status: "ok", data: await load() };
  } catch (error) {
    const status = graphStatus(error);
    if (status === 401 || status === 403) return { status: "forbidden", message: errorMessage(error).slice(0, 300) };
    return { status: "error", message: errorMessage(error).slice(0, 300) };
  }
}

// ── Postes (Intune) ─────────────────────────────────────────────────

export interface ComplianceDevice {
  id: string;
  deviceName: string;
  operatingSystem: string | null;
  osVersion: string | null;
  complianceState: string | null;
  userPrincipalName: string | null;
  lastSyncDateTime: string | null;
}

/** Regroupement affiché des états `complianceState` d'Intune. */
export type ComplianceBucket = "compliant" | "noncompliant" | "grace" | "unknown";

export const BUCKET_LABELS: Record<ComplianceBucket, string> = {
  compliant: "Conforme",
  noncompliant: "Non conforme",
  grace: "Période de grâce",
  unknown: "Inconnu",
};

/**
 * `complianceState` (v1.0) : unknown, compliant, noncompliant, conflict, error, inGracePeriod,
 * configManager. Conflit et erreur sont comptés comme non conformes (le poste n'est pas jugé
 * conforme) ; configManager (conformité gérée par ConfigMgr) et les valeurs inconnues comme inconnus.
 */
export function complianceBucket(state: string | null | undefined): ComplianceBucket {
  switch ((state ?? "").toLowerCase()) {
    case "compliant": return "compliant";
    case "noncompliant":
    case "conflict":
    case "error": return "noncompliant";
    case "ingraceperiod": return "grace";
    default: return "unknown";
  }
}

export const COMPLIANCE_STATE_LABELS: Record<string, string> = {
  compliant: "Conforme",
  noncompliant: "Non conforme",
  conflict: "Conflit",
  error: "Erreur",
  inGracePeriod: "Période de grâce",
  configManager: "Géré par ConfigMgr",
  unknown: "Inconnu",
};

export const complianceStateLabel = (state: string | null | undefined) =>
  (state && COMPLIANCE_STATE_LABELS[state]) || state || "Inconnu";

export type BucketCounts = Record<ComplianceBucket, number> & { total: number };

const emptyCounts = (): BucketCounts => ({ compliant: 0, noncompliant: 0, grace: 0, unknown: 0, total: 0 });

export const osLabel = (os: string | null | undefined) => (os ?? "").trim() || "Inconnu";

/** Répartition par état de conformité, globale et par système d'exploitation (OS les plus présents d'abord). */
export function complianceByOs(devices: readonly ComplianceDevice[]): {
  total: BucketCounts;
  byOs: { os: string; counts: BucketCounts }[];
} {
  const total = emptyCounts();
  const map = new Map<string, BucketCounts>();
  for (const d of devices) {
    const b = complianceBucket(d.complianceState);
    const os = osLabel(d.operatingSystem);
    const c = map.get(os) ?? emptyCounts();
    c[b]++; c.total++;
    total[b]++; total.total++;
    map.set(os, c);
  }
  const byOs = [...map.entries()]
    .map(([os, counts]) => ({ os, counts }))
    .sort((a, b) => b.counts.total - a.counts.total || a.os.localeCompare(b.os, "fr"));
  return { total, byOs };
}

/** Pourcentage arrondi (0 si total nul). */
export const percent = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);

/** Postes non conformes puis en période de grâce, chacun par nom. */
export function nonCompliantDevices(devices: readonly ComplianceDevice[]): ComplianceDevice[] {
  const order: Partial<Record<ComplianceBucket, number>> = { noncompliant: 0, grace: 1 };
  return devices
    .filter((d) => order[complianceBucket(d.complianceState)] !== undefined)
    .sort((a, b) =>
      (order[complianceBucket(a.complianceState)] ?? 0) - (order[complianceBucket(b.complianceState)] ?? 0) ||
      a.deviceName.localeCompare(b.deviceName, "fr"));
}

export const STALE_SYNC_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Postes sans synchronisation depuis plus de `days` jours (ou jamais), les plus anciens d'abord. */
export function staleDevices(
  devices: readonly ComplianceDevice[],
  now: number = Date.now(),
  days: number = STALE_SYNC_DAYS
): ComplianceDevice[] {
  const limit = now - days * DAY_MS;
  const time = (d: ComplianceDevice) => {
    const t = d.lastSyncDateTime ? new Date(d.lastSyncDateTime).getTime() : NaN;
    // Intune renvoie 0001-01-01 pour « jamais » : traité comme absent.
    return Number.isNaN(t) || t <= 0 ? null : t;
  };
  return devices
    .filter((d) => { const t = time(d); return t === null || t < limit; })
    .sort((a, b) => (time(a) ?? 0) - (time(b) ?? 0));
}

// ── Stratégies de conformité ────────────────────────────────────────

/** Vue d'ensemble des postes d'une stratégie (`deviceComplianceDeviceOverview`, beta). */
export interface PolicyDeviceOverview {
  successCount: number;
  errorCount: number;
  failedCount: number;
  conflictCount: number | null;
  notApplicableCount: number;
  pendingCount: number;
  lastUpdateDateTime: string | null;
}

/** Paramètre d'une stratégie (`settingStateDeviceSummary`, v1.0). */
export interface PolicySettingSummary {
  settingName: string;
  instancePath: string | null;
  compliantDeviceCount: number;
  nonCompliantDeviceCount: number;
  errorDeviceCount: number;
  conflictDeviceCount: number;
  remediatedDeviceCount: number;
  notApplicableDeviceCount: number;
  unknownDeviceCount: number;
}

export interface CompliancePolicy {
  id: string;
  displayName: string;
  description: string | null;
  odataType: string | null;
  lastModifiedDateTime: string | null;
  /** null : vue d'ensemble indisponible pour cette stratégie. */
  overview: PolicyDeviceOverview | null;
  /** null : détail par paramètre indisponible. */
  settings: PolicySettingSummary[] | null;
}

export interface DevicesComplianceResponse {
  devices: Section<ComplianceDevice[]>;
  policies: Section<CompliancePolicy[]>;
}

const PLATFORM_LABELS: Record<string, string> = {
  windows10CompliancePolicy: "Windows 10/11",
  windows81CompliancePolicy: "Windows 8.1",
  windowsPhone81CompliancePolicy: "Windows Phone 8.1",
  iosCompliancePolicy: "iOS/iPadOS",
  macOSCompliancePolicy: "macOS",
  androidCompliancePolicy: "Android (administrateur d'appareil)",
  androidWorkProfileCompliancePolicy: "Android (profil professionnel)",
  androidDeviceOwnerCompliancePolicy: "Android Enterprise (entièrement géré)",
  aospDeviceOwnerCompliancePolicy: "Android (AOSP)",
  windows10MobileCompliancePolicy: "Windows 10 Mobile",
};

/** Plateforme d'une stratégie, déduite de son `@odata.type` (`#microsoft.graph.windows10CompliancePolicy`). */
export function policyPlatform(odataType: string | null | undefined): string {
  const name = (odataType ?? "").replace(/^#?microsoft\.graph\./, "");
  if (!name) return "—";
  return PLATFORM_LABELS[name] ?? name.replace(/CompliancePolicy$/, "");
}

/** Nombre de postes en échec pour une stratégie (non conformes + erreurs + conflits). */
export const policyFailures = (o: PolicyDeviceOverview | null) =>
  o ? o.failedCount + o.errorCount + (o.conflictCount ?? 0) : 0;

/** Stratégies triées : celles qui ont le plus de postes en échec d'abord, puis par nom. */
export const sortPolicies = (policies: readonly CompliancePolicy[]) =>
  [...policies].sort((a, b) => policyFailures(b.overview) - policyFailures(a.overview) || a.displayName.localeCompare(b.displayName, "fr"));

export interface FailedSetting {
  policyId: string;
  policyName: string;
  setting: string;
  settingName: string;
  nonCompliant: number;
  error: number;
  conflict: number;
}

/** Libellé court d'un paramètre (`Windows10CompliancePolicy.PasswordRequired` → `PasswordRequired`). */
export const settingLabel = (name: string) => name.split(".").pop() || name;

/** Paramètres d'au moins un poste en échec, toutes stratégies confondues, les plus touchés d'abord. */
export function failedSettings(policies: readonly CompliancePolicy[]): FailedSetting[] {
  return policies
    .flatMap((p) => (p.settings ?? []).map((s) => ({
      policyId: p.id,
      policyName: p.displayName,
      setting: settingLabel(s.settingName),
      settingName: s.settingName,
      nonCompliant: s.nonCompliantDeviceCount,
      error: s.errorDeviceCount,
      conflict: s.conflictDeviceCount,
    })))
    .filter((s) => s.nonCompliant + s.error + s.conflict > 0)
    .sort((a, b) => (b.nonCompliant + b.error + b.conflict) - (a.nonCompliant + a.error + a.conflict) ||
      a.setting.localeCompare(b.setting, "fr"));
}

// ── Secure Score ────────────────────────────────────────────────────

export interface ScorePoint {
  createdDateTime: string;
  currentScore: number;
  maxScore: number;
}

export interface ComparativeScore {
  basis: string;
  averageScore: number;
}

export type ControlStatus = "done" | "partial" | "todo" | "thirdParty" | "ignored" | "deprecated";

export const CONTROL_STATUS_LABELS: Record<ControlStatus, string> = {
  done: "Fait",
  partial: "Partiel",
  todo: "À faire",
  thirdParty: "Solution tierce",
  ignored: "Risque accepté",
  deprecated: "Obsolète",
};

export interface ControlRow {
  id: string;
  title: string;
  category: string;
  service: string | null;
  score: number | null;
  maxScore: number;
  status: ControlStatus;
  /** Dernier état saisi dans le portail (`controlStateUpdates`), normalisé en minuscules. */
  state: string | null;
  stateUpdatedBy: string | null;
  stateUpdatedDateTime: string | null;
  actionUrl: string | null;
  rank: number | null;
  tier: string | null;
  userImpact: string | null;
  implementationCost: string | null;
  remediation: string | null;
}

export interface SecureScoreResponse {
  /** Historique (le plus récent en dernier) et comparaisons du dernier relevé. */
  score: Section<{ history: ScorePoint[]; averages: ComparativeScore[]; enabledServices: string[] }>;
  controls: Section<ControlRow[]>;
}

export const COMPARATIVE_LABELS: Record<string, string> = {
  AllTenants: "Moyenne de tous les tenants",
  TotalSeats: "Organisations de taille similaire",
  IndustryTypes: "Organisations du même secteur",
};

export const comparativeLabel = (basis: string) => COMPARATIVE_LABELS[basis] ?? basis;

export interface ControlProfileInput {
  id: string;
  title: string | null;
  controlCategory: string | null;
  service: string | null;
  maxScore: number | null;
  deprecated: boolean | null;
  actionUrl: string | null;
  rank: number | null;
  tier: string | null;
  userImpact: string | null;
  implementationCost: string | null;
  remediation: string | null;
  controlStateUpdates: { state: string | null; updatedBy: string | null; updatedDateTime: string | null }[] | null;
}

export interface ControlScoreInput {
  controlName: string;
  score: number | null;
}

/** Dernière mise à jour d'état d'un contrôle (la plus récente par date). */
export function latestState(updates: ControlProfileInput["controlStateUpdates"]) {
  if (!updates?.length) return null;
  return [...updates].sort((a, b) =>
    (b.updatedDateTime ? Date.parse(b.updatedDateTime) || 0 : 0) - (a.updatedDateTime ? Date.parse(a.updatedDateTime) || 0 : 0))[0];
}

/**
 * État d'implémentation : obsolète, puis état saisi par l'administrateur (« ignored » = risque
 * accepté, « thirdParty » = couvert par une solution tierce), puis points obtenus au dernier relevé.
 */
export function controlStatus(deprecated: boolean, state: string | null, score: number | null, maxScore: number): ControlStatus {
  if (deprecated) return "deprecated";
  if (state === "ignored") return "ignored";
  if (state === "thirdparty") return "thirdParty";
  if (score == null || score <= 0) return maxScore <= 0 && score != null ? "done" : "todo";
  return score >= maxScore ? "done" : "partial";
}

/** Croise les profils de contrôle avec les scores du dernier relevé (`controlName` = id du profil). */
export function buildControlRows(profiles: readonly ControlProfileInput[], scores: readonly ControlScoreInput[]): ControlRow[] {
  const byName = new Map(scores.map((s) => [s.controlName, s.score]));
  return profiles.map((p) => {
    const st = latestState(p.controlStateUpdates);
    const state = st?.state ? st.state.toLowerCase() : null;
    const maxScore = p.maxScore ?? 0;
    const score = byName.has(p.id) ? (byName.get(p.id) ?? null) : null;
    return {
      id: p.id,
      title: p.title || p.id,
      category: p.controlCategory || "Autre",
      service: p.service,
      score,
      maxScore,
      status: controlStatus(p.deprecated === true, state, score, maxScore),
      state,
      stateUpdatedBy: st?.updatedBy ?? null,
      stateUpdatedDateTime: st?.updatedDateTime ?? null,
      actionUrl: p.actionUrl,
      rank: p.rank,
      tier: p.tier,
      userImpact: p.userImpact,
      implementationCost: p.implementationCost,
      remediation: p.remediation,
    };
  });
}

export type ControlFilter = "todo" | "done" | "ignored" | "all";

const FILTER_STATUSES: Record<Exclude<ControlFilter, "all">, ControlStatus[]> = {
  todo: ["todo", "partial"],
  done: ["done", "thirdParty"],
  ignored: ["ignored"],
};

export const matchesControlFilter = (status: ControlStatus, filter: ControlFilter) =>
  filter === "all" || FILTER_STATUSES[filter].includes(status);

/** Points encore disponibles sur un contrôle. */
export const controlGain = (c: ControlRow) => Math.max(0, c.maxScore - (c.score ?? 0));

/** Contrôles à plus fort gain potentiel d'abord, puis selon le classement Microsoft (`rank`). */
export const sortControls = (rows: readonly ControlRow[]) =>
  [...rows].sort((a, b) => controlGain(b) - controlGain(a) || (a.rank ?? 9999) - (b.rank ?? 9999) || a.title.localeCompare(b.title, "fr"));

/** Historique trié chronologiquement, un relevé par jour (le plus récent du jour). */
export function scoreHistory(points: readonly ScorePoint[]): ScorePoint[] {
  const byDay = new Map<string, ScorePoint>();
  for (const p of points) {
    const day = p.createdDateTime.slice(0, 10);
    const prev = byDay.get(day);
    if (!prev || p.createdDateTime > prev.createdDateTime) byDay.set(day, p);
  }
  return [...byDay.values()].sort((a, b) => a.createdDateTime.localeCompare(b.createdDateTime));
}

/** Tracé SVG (`d`) d'une sparkline dans une boîte `width` × `height` ; chaîne vide sous 2 points. */
export function sparklinePath(values: readonly number[], width: number, height: number, pad = 2): string {
  if (values.length < 2) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = (width - pad * 2) / (values.length - 1);
  return values
    .map((v, i) => {
      const x = pad + i * step;
      const y = max === min ? height / 2 : pad + (1 - (v - min) / span) * (height - pad * 2);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

/** Variation entre le premier et le dernier point (en points de score). */
export const scoreDelta = (history: readonly ScorePoint[]) =>
  history.length < 2 ? 0 : history[history.length - 1].currentScore - history[0].currentScore;

// ── Purview ─────────────────────────────────────────────────────────

export interface SensitivityLabelRow {
  id: string;
  name: string;
  parent: string | null;
  description: string | null;
  priority: number | null;
  active: boolean | null;
  hasProtection: boolean | null;
  applicableTo: string | null;
  color: string | null;
}

/**
 * `tenant` : toutes les étiquettes du tenant (v1.0 `/security/dataSecurityAndGovernance/sensitivityLabels`,
 * permission SensitivityLabel.Read) ; `user` : repli beta `/me/security/informationProtection/sensitivityLabels`
 * (InformationProtectionPolicy.Read), limité aux étiquettes publiées pour le compte connecté.
 */
export type SensitivitySource = "tenant" | "user";

export interface RetentionLabelRow {
  id: string;
  displayName: string;
  descriptionForAdmins: string | null;
  descriptionForUsers: string | null;
  isInUse: boolean | null;
  behaviorDuringRetentionPeriod: string | null;
  actionAfterRetentionPeriod: string | null;
  retentionTrigger: string | null;
  /** null = conservation illimitée ; undefined = inconnue. */
  retentionDays: number | null | undefined;
  labelToBeApplied: string | null;
  lastModifiedDateTime: string | null;
}

export interface PurviewResponse {
  sensitivity: Section<{ source: SensitivitySource; items: SensitivityLabelRow[] }>;
  retention: Section<RetentionLabelRow[]>;
}

/** Étiquettes de confidentialité par priorité (la plus prioritaire d'abord), sous-étiquettes sous leur parent. */
export function sortSensitivityLabels(rows: readonly SensitivityLabelRow[]): SensitivityLabelRow[] {
  return [...rows].sort((a, b) => (a.priority ?? 9999) - (b.priority ?? 9999) || a.name.localeCompare(b.name, "fr"));
}

/** Durée de rétention lisible (« 730 jours (2 ans) », « Illimitée »). */
export function formatRetention(days: number | null | undefined): string {
  if (days === null) return "Illimitée";
  if (days === undefined || Number.isNaN(days)) return "—";
  const base = `${days} jour${days > 1 ? "s" : ""}`;
  if (days >= 365 && days % 365 === 0) { const y = days / 365; return `${base} (${y} an${y > 1 ? "s" : ""})`; }
  if (days >= 30 && days % 30 === 0) return `${base} (${days / 30} mois)`;
  return base;
}

/** Durée en jours depuis `retentionDuration` (`retentionDurationInDays.days` peut être une chaîne). */
export function retentionDays(duration: { "@odata.type"?: string; days?: number | string | null } | null | undefined): number | null | undefined {
  if (!duration) return undefined;
  if ((duration["@odata.type"] ?? "").toLowerCase().includes("forever")) return null;
  if (duration.days == null) return undefined;
  const n = Number(duration.days);
  return Number.isFinite(n) ? n : undefined;
}

export const RETENTION_ACTION_LABELS: Record<string, string> = {
  none: "Aucune",
  delete: "Suppression",
  startDispositionReview: "Révision avant destruction",
  relabel: "Réétiquetage",
};

export const RETENTION_TRIGGER_LABELS: Record<string, string> = {
  dateLabeled: "Date d'étiquetage",
  dateCreated: "Date de création",
  dateModified: "Date de dernière modification",
  dateOfEvent: "Événement",
};

export const RETENTION_BEHAVIOR_LABELS: Record<string, string> = {
  doNotRetain: "Ne pas conserver",
  retain: "Conserver",
  retainAsRecord: "Conserver comme enregistrement",
  retainAsRegulatoryRecord: "Enregistrement réglementaire",
};

export const labelOf = (map: Record<string, string>, value: string | null | undefined) =>
  value ? (map[value] ?? value) : "—";

export const PURVIEW_PORTAL_URL = "https://purview.microsoft.com";
