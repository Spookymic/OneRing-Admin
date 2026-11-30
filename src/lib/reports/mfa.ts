/**
 * Rapport « État MFA des comptes ». Fonction pure : réponses des routes MFA / administrateurs
 * et liste des comptes → classeur Excel.
 */

import type { XlsxColumn, XlsxSheet } from "@/lib/xlsx";
import type { M365User } from "@/services/graph/users";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  authMethodLabel, mfaOrigin, summarizeAdmins, summarizeMfa, summarizeMfaByOrigin,
  MFA_ORIGIN_LABELS,
  type AdminReportResponse, type MfaReportResponse,
} from "@/lib/identity-reports";
import {
  ACCOUNT_STATUS_COL, MFA_OFF, MFA_ON,
  accountStatusLabel, accountTypeLabel, yesNo,
  type AccountTypePatterns, type ReportWorkbook,
} from "./common";

export interface MfaReportInput {
  /** Rapport MFA pris en charge (`supported` vrai) : la page gère le cas indisponible. */
  mfa: MfaReportResponse;
  users: M365User[];
  /** Colonne « Administrateur » : best-effort, null si les rôles n'ont pas pu être lus. */
  admins: AdminReportResponse | null;
  patterns: AccountTypePatterns;
}

export function buildMfaReport({ mfa, users, admins, patterns }: MfaReportInput): ReportWorkbook {
  const byId = new Map(users.map((u) => [u.id, u]));
  const adminIds = new Set(admins ? summarizeAdmins(admins.assignments).userIds : []);
  const typeLabel = (u: M365User | undefined, fallback: string | null) =>
    u ? accountTypeLabel(u, patterns) : fallback === "Guest" ? "Invité" : (fallback ?? "");

  const rows = mfa.users
    .map((r) => {
      const u = byId.get(r.id);
      const enabled = u?.accountEnabled ?? r.accountEnabled;
      return {
        nom: r.displayName,
        upn: r.userPrincipalName,
        origine: MFA_ORIGIN_LABELS[mfaOrigin(r)],
        type: typeLabel(u, r.userType),
        statut: accountStatusLabel(enabled),
        admin: admins ? yesNo(adminIds.has(r.id)) : "",
        mfa: r.mfaRegistered ? MFA_ON : MFA_OFF,
        methodes: r.methods.map(authMethodLabel).join(", "),
        defaut: r.defaultMethod ? authMethodLabel(r.defaultMethod) : "",
        sansMdp: yesNo(r.passwordlessCapable),
        maj: formatDate(r.lastUpdated),
        _enabled: enabled === true,
        _guest: mfaOrigin(r) === "guest",
      };
    })
    .sort((a, b) =>
      a.origine.localeCompare(b.origine) || a.mfa.localeCompare(b.mfa) || a.nom.localeCompare(b.nom, "fr"));

  const cols: XlsxColumn[] = [
    { header: "Nom", key: "nom", width: 28 },
    { header: "UPN", key: "upn", width: 34 },
    { header: "Origine", key: "origine", width: 10 },
    { header: "Type de compte", key: "type", width: 16 },
    ACCOUNT_STATUS_COL,
    { header: "Administrateur", key: "admin", width: 14 },
    { header: "MFA", key: "mfa", width: 10 },
    { header: "Méthodes enregistrées", key: "methodes", width: 50 },
    { header: "Méthode par défaut", key: "defaut", width: 26 },
    { header: "Sans mot de passe", key: "sansMdp", width: 16 },
    { header: "Mis à jour le", key: "maj", width: 14 },
  ];
  const enabledRows = mfa.users.filter((r) => byId.get(r.id)?.accountEnabled === true);
  const byOrigin = summarizeMfaByOrigin(mfa.users, byId);
  const internalAll = summarizeMfa(enabledRows.filter((r) => mfaOrigin(r) === "internal"));
  const enabledAll = summarizeMfa(enabledRows);
  const adminsWithoutMfa = rows.filter((r) => r.admin === "Oui" && r.mfa === MFA_OFF && r._enabled).length;
  const internalMissing = rows.filter((r) => r.mfa === MFA_OFF && r._enabled && !r._guest);
  const guestMissing = rows.filter((r) => r.mfa === MFA_OFF && r._enabled && r._guest);

  const synthese: XlsxSheet = {
    name: "Synthèse",
    columns: [
      { header: "Indicateur", key: "k", width: 58 },
      { header: "Valeur", key: "v", width: 70 },
    ],
    rows: [
      { k: "Source", v: mfa.source === "registrationDetails" ? "Rapport Entra « User registration details »" : "Méthodes d'authentification lues compte par compte (comptes activés)" },
      { k: "MFA internes (comptes utilisateurs actifs)", v: `${byOrigin.internal.enabled} / ${byOrigin.internal.total} (${byOrigin.internal.percent} %)` },
      { k: "MFA invités (invités activés)", v: `${byOrigin.guest.enabled} / ${byOrigin.guest.total} (${byOrigin.guest.percent} %)` },
      { k: "Écart internes − invités", v: `${byOrigin.internal.percent - byOrigin.guest.percent} points` },
      { k: "Administrateurs activés sans MFA", v: admins ? adminsWithoutMfa : "Rôles non lisibles" },
      { k: "Détail par origine", v: "Feuille « Internes vs invités »" },
      {
        k: "Note sur les invités",
        v: "Seules les méthodes enregistrées dans CE tenant sont visibles. Un invité qui fait son MFA dans son " +
          "tenant d'origine apparaît « Inactif » ici ; c'est attendu si les paramètres d'accès inter-locataires " +
          "font confiance au MFA du tenant d'origine.",
      },
      { k: "Généré le", v: formatDateTime(mfa.generatedAt) },
    ],
  };

  const compareRow = (origine: string, perimetre: string, s: ReturnType<typeof summarizeMfa>) => ({
    origine, perimetre, total: s.total, actif: s.enabled, inactif: s.disabled, pct: `${s.percent} %`,
  });
  const comparison: XlsxSheet = {
    name: "Internes vs invités",
    columns: [
      { header: "Origine", key: "origine", width: 12 },
      { header: "Périmètre", key: "perimetre", width: 62 },
      { header: "Comptes", key: "total", width: 10 },
      { header: "MFA actif", key: "actif", width: 11 },
      { header: "MFA inactif", key: "inactif", width: 12 },
      { header: "% MFA", key: "pct", width: 9 },
    ],
    rows: [
      compareRow("Interne", "Comptes utilisateurs actifs (membres activés et licenciés)", byOrigin.internal),
      compareRow("Interne", "Tous les comptes internes activés (y compris boîtes partagées, salles, comptes de service)", internalAll),
      compareRow("Invité", "Invités activés", byOrigin.guest),
      compareRow("Total", "Tous les comptes activés", enabledAll),
    ],
  };

  return {
    baseName: "rapport-mfa",
    // ExcelJS ne retient que les clés déclarées en colonnes : _enabled / _guest n'apparaissent pas dans le fichier.
    sheets: [
      synthese,
      comparison,
      { name: "Internes sans MFA", columns: cols, rows: internalMissing },
      { name: "Invités sans MFA", columns: cols, rows: guestMissing },
      { name: "Tous les comptes", columns: cols, rows },
    ],
    summary:
      `MFA internes : ${byOrigin.internal.percent} % (${byOrigin.internal.enabled}/${byOrigin.internal.total}) · ` +
      `invités : ${byOrigin.guest.percent} % (${byOrigin.guest.enabled}/${byOrigin.guest.total})` +
      (adminsWithoutMfa > 0 ? ` — ${adminsWithoutMfa} administrateur(s) sans MFA.` : "."),
  };
}
