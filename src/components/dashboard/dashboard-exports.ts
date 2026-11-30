import { format } from "date-fns";
import type { M365User } from "@/services/graph/users";
import type { GroupWithType } from "@/hooks/use-directory";
import type { SubscribedSku } from "@/services/graph/licenses";
import { detectAccountType, ACCOUNT_TYPE_CONFIG } from "@/lib/account-types";
import { getSkuFriendlyName } from "@/lib/license-names";
import type { AuditLogEntry } from "@/lib/audit-types";
import { downloadXlsx, type XlsxSheet } from "@/lib/xlsx";
import { USAGE_STATUS_LABELS } from "@/lib/credential-usage";
import { GROUP_TYPE_LABEL } from "@/lib/group-kinds";
import { formatDate, formatDateTime } from "@/lib/format";
import type {
  Anomaly, DisabledOwnerGroup, ExpiringCredential, GroupRef, InactiveGuest, InactiveUser, LicenseConflict,
} from "./use-dashboard-data";

// ── Exports Excel du tableau de bord (par cadre + global) ─────────
// Fonctions pures : chaque `build*` reçoit les données du cadre et renvoie une feuille.

/** Libellés des actions d'audit affichées dans « Modifications récentes ». */
export const AUDIT_ACTION_LABELS: Record<string, string> = {
  GROUP_MEMBER_ADD: "Ajout membre",
  GROUP_MEMBER_REMOVE: "Retrait membre",
  GROUP_OWNER_ADD: "Ajout owner",
  GROUP_OWNER_REMOVE: "Retrait owner",
  GROUP_CREATE: "Groupe créé",
  LICENSE_ASSIGN: "Licence assignée",
  LICENSE_REMOVE: "Licence retirée",
  PASSWORD_RESET: "Réinit. MDP",
  ACCOUNT_DISABLE: "Compte désactivé",
  ACCOUNT_ENABLE: "Compte réactivé",
  ROLE_ASSIGN: "Rôle attribué",
  ROLE_REMOVE: "Rôle retiré",
  OOO_UPDATE: "Absence mail",
  TEAMS_STATUS_UPDATE: "Statut Teams",
  DEVICE_DELETE: "Machine supprimée",
};

const dstr = () => format(new Date(), "yyyy-MM-dd");
const typeLabel = (u: M365User) => ACCOUNT_TYPE_CONFIG[detectAccountType(u)]?.label ?? detectAccountType(u);

/** Télécharge une feuille seule : onering-<nom>-<date du jour>.xlsx */
export function exportSheet(name: string, sheet: XlsxSheet): void {
  downloadXlsx(`onering-${name}-${dstr()}`, [sheet]);
}

export function buildSynthese(
  users: M365User[] | undefined,
  groups: GroupWithType[] | undefined,
  accountTypeBreakdown: Record<string, number> | null
): XlsxSheet {
  const rows: Record<string, unknown>[] = [];
  if (users) {
    rows.push({ c: "Utilisateurs", m: "Total", v: users.length });
    rows.push({ c: "Utilisateurs", m: "Actifs", v: users.filter((u) => u.accountEnabled).length });
    rows.push({ c: "Utilisateurs", m: "Désactivés", v: users.filter((u) => !u.accountEnabled).length });
    rows.push({ c: "Utilisateurs", m: "Invités", v: users.filter((u) => u.userType === "Guest").length });
    rows.push({ c: "Utilisateurs", m: "Avec licence", v: users.filter((u) => u.assignedLicenses.length > 0).length });
    for (const [t, n] of Object.entries(accountTypeBreakdown ?? {})) {
      rows.push({ c: "Type de compte", m: ACCOUNT_TYPE_CONFIG[t as keyof typeof ACCOUNT_TYPE_CONFIG]?.label ?? t, v: n });
    }
  }
  if (groups) {
    rows.push({ c: "Groupes", m: "Total", v: groups.length });
    rows.push({ c: "Groupes", m: "Microsoft 365", v: groups.filter((g) => g.type === "unified").length });
    rows.push({ c: "Groupes", m: "Sécurité", v: groups.filter((g) => g.type === "security").length });
    rows.push({ c: "Groupes", m: "Distribution", v: groups.filter((g) => g.type === "distribution").length });
  }
  return {
    name: "Synthèse",
    columns: [
      { header: "Catégorie", key: "c", width: 24 },
      { header: "Métrique", key: "m", width: 32 },
      { header: "Valeur", key: "v", width: 14 },
    ],
    rows,
  };
}

export function buildAnomalies(allAnomalies: Anomaly[]): XlsxSheet {
  return {
    name: "Anomalies",
    columns: [
      { header: "Anomalie", key: "anomalie", width: 42 },
      { header: "Sévérité", key: "severite", width: 12 },
      { header: "Nom", key: "nom", width: 28 },
      { header: "UPN", key: "upn", width: 34 },
      { header: "Type de compte", key: "type", width: 18 },
      { header: "Statut", key: "statut", width: 12 },
      { header: "Nb licences", key: "licences", width: 12 },
      { header: "Invité", key: "invite", width: 10 },
    ],
    rows: allAnomalies.flatMap((a) =>
      a.users.map((u) => ({
        anomalie: a.label,
        severite: a.severity,
        nom: u.displayName,
        upn: u.userPrincipalName,
        type: typeLabel(u),
        statut: u.accountEnabled ? "Actif" : "Désactivé",
        licences: u.assignedLicenses.length,
        invite: u.userType === "Guest" ? "Oui" : "Non",
      }))
    ),
  };
}

export function buildLicences(skus: SubscribedSku[] | undefined): XlsxSheet {
  return {
    name: "Licences",
    columns: [
      { header: "Licence", key: "licence", width: 42 },
      { header: "SKU", key: "sku", width: 28 },
      { header: "Consommées", key: "consommees", width: 12 },
      { header: "Total", key: "total", width: 10 },
      { header: "Disponibles", key: "dispo", width: 12 },
      { header: "% occupé", key: "pct", width: 10 },
    ],
    rows: (skus ?? []).map((s) => {
      const total = s.prepaidUnits.enabled;
      return {
        licence: getSkuFriendlyName(s.skuPartNumber),
        sku: s.skuPartNumber,
        consommees: s.consumedUnits,
        total,
        dispo: Math.max(0, total - s.consumedUnits),
        pct: total > 0 ? Math.round((s.consumedUnits / total) * 100) : 0,
      };
    }),
  };
}

/** Feuille « groupe / type » (groupes sans propriétaire, groupes vides). */
function buildGroupList(name: string, groups: GroupRef[] | undefined): XlsxSheet {
  return {
    name,
    columns: [
      { header: "Groupe", key: "nom", width: 40 },
      { header: "Type", key: "type", width: 18 },
    ],
    rows: (groups ?? []).map((g) => ({ nom: g.displayName, type: GROUP_TYPE_LABEL[g.type] ?? g.type })),
  };
}

export const buildOwnerless = (groups: GroupRef[] | undefined): XlsxSheet =>
  buildGroupList("Groupes sans propriétaire", groups);

export const buildEmpty = (groups: GroupRef[] | undefined): XlsxSheet =>
  buildGroupList("Groupes vides", groups);

export function buildDisabledOwners(groups: DisabledOwnerGroup[] | undefined): XlsxSheet {
  return {
    name: "Propriétaires désactivés",
    columns: [
      { header: "Groupe", key: "groupe", width: 40 },
      { header: "Type", key: "type", width: 18 },
      { header: "Email du groupe", key: "mail", width: 34 },
      { header: "Propriétaire désactivé", key: "owner", width: 28 },
      { header: "UPN propriétaire", key: "upn", width: 34 },
    ],
    rows: (groups ?? []).flatMap((g) =>
      g.owners.map((o) => ({
        groupe: g.displayName,
        type: GROUP_TYPE_LABEL[g.type] ?? g.type,
        mail: g.mail ?? "",
        owner: o.displayName,
        upn: o.userPrincipalName ?? "",
      }))
    ),
  };
}

export function buildCreds(creds: ExpiringCredential[]): XlsxSheet {
  return {
    name: "Secrets et certificats",
    columns: [
      { header: "Application", key: "app", width: 36 },
      { header: "Type", key: "type", width: 14 },
      { header: "Nom", key: "nom", width: 28 },
      { header: "Expiration", key: "exp", width: 14 },
      { header: "Jours restants", key: "jours", width: 14 },
      { header: "Statut", key: "statut", width: 14 },
      { header: "Utilisation", key: "usage", width: 30 },
    ],
    rows: creds.map((c) => ({
      app: c.appName,
      type: c.type === "secret" ? "Secret" : "Certificat",
      nom: c.name ?? "",
      exp: formatDate(c.endDateTime),
      jours: c.daysLeft,
      statut: c.daysLeft < 0 ? "Expiré" : c.daysLeft <= 7 ? "Critique" : "Bientôt",
      usage: c.usage ? USAGE_STATUS_LABELS[c.usage] : "",
    })),
  };
}

export function buildInactiveUsers(users: InactiveUser[]): XlsxSheet {
  return {
    name: "Utilisateurs inactifs",
    columns: [
      { header: "Nom", key: "nom", width: 28 },
      { header: "UPN", key: "upn", width: 34 },
      { header: "Nb licences", key: "licences", width: 12 },
      { header: "Dernier accès", key: "acces", width: 16 },
    ],
    rows: users.map((u) => ({
      nom: u.displayName,
      upn: u.userPrincipalName,
      licences: u.licenseCount,
      acces: formatDate(u.lastSignIn, "jamais connecté"),
    })),
  };
}

export function buildInactiveGuests(guests: InactiveGuest[]): XlsxSheet {
  return {
    name: "Invités inactifs",
    columns: [
      { header: "Nom", key: "nom", width: 28 },
      { header: "UPN", key: "upn", width: 40 },
      { header: "Dernier accès", key: "acces", width: 16 },
      { header: "Créé le", key: "cree", width: 14 },
    ],
    rows: guests.map((g) => ({
      nom: g.displayName,
      upn: g.userPrincipalName,
      acces: formatDate(g.lastSignIn, "jamais connecté"),
      cree: formatDate(g.createdDateTime),
    })),
  };
}

export function buildLicenseConflicts(conflicts: LicenseConflict[], skuName: (skuId: string) => string): XlsxSheet {
  return {
    name: "Licences en conflit",
    columns: [
      { header: "Nom", key: "nom", width: 28 },
      { header: "UPN", key: "upn", width: 34 },
      { header: "Licences en conflit", key: "conflits", width: 50 },
    ],
    rows: conflicts.map((u) => ({
      nom: u.displayName,
      upn: u.userPrincipalName,
      conflits: u.skuIds.map(skuName).join(", "),
    })),
  };
}

export function buildAudit(auditLogs: AuditLogEntry[] | undefined): XlsxSheet {
  return {
    name: "Historique récent",
    columns: [
      { header: "Date", key: "date", width: 18 },
      { header: "Administrateur", key: "admin", width: 34 },
      { header: "Action", key: "action", width: 22 },
      { header: "Cible", key: "cible", width: 34 },
    ],
    rows: (auditLogs ?? []).map((l) => ({
      date: formatDateTime(l.createdAt),
      admin: l.userUpn ?? "",
      action: AUDIT_ACTION_LABELS[l.action] ?? l.action,
      cible: l.targetName ?? "",
    })),
  };
}

export interface DashboardExportData {
  users: M365User[] | undefined;
  groups: GroupWithType[] | undefined;
  skus: SubscribedSku[] | undefined;
  accountTypeBreakdown: Record<string, number> | null;
  allAnomalies: Anomaly[];
  ownerlessGroups: GroupRef[] | undefined;
  disabledOwnerGroups: DisabledOwnerGroup[] | undefined;
  emptyGroups: GroupRef[] | undefined;
  expiringCreds: ExpiringCredential[];
  inactiveUsers: InactiveUser[];
  inactiveGuests: InactiveGuest[];
  licenseConflicts: LicenseConflict[];
  skuName: (skuId: string) => string;
  auditLogs: AuditLogEntry[] | undefined;
}

/** Classeur complet du tableau de bord (feuilles vides omises). */
export function exportAll(d: DashboardExportData): void {
  downloadXlsx(`onering-dashboard-${dstr()}`, [
    buildSynthese(d.users, d.groups, d.accountTypeBreakdown),
    buildAnomalies(d.allAnomalies),
    buildLicences(d.skus),
    buildOwnerless(d.ownerlessGroups),
    buildDisabledOwners(d.disabledOwnerGroups),
    buildEmpty(d.emptyGroups),
    buildCreds(d.expiringCreds),
    buildInactiveUsers(d.inactiveUsers),
    buildInactiveGuests(d.inactiveGuests),
    buildLicenseConflicts(d.licenseConflicts, d.skuName),
    buildAudit(d.auditLogs),
  ].filter((s) => s.rows.length > 0));
}
