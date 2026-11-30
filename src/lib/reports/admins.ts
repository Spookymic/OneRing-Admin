/**
 * Rapport « Comptes administrateurs ». Fonction pure : attributions de rôles Entra (et état MFA
 * en best-effort) → classeur Excel.
 */

import type { XlsxColumn } from "@/lib/xlsx";
import { formatDateTime } from "@/lib/format";
import {
  isCriticalRole, summarizeAdmins,
  type AdminAssignment, type AdminPrincipalType, type AdminReportResponse, type MfaReportResponse,
} from "@/lib/identity-reports";
import {
  ACCOUNT_STATUS_COL, MFA_OFF, MFA_ON, STATUS_ENABLED,
  accountStatusLabel,
  type ReportWorkbook,
} from "./common";

const PRINCIPAL_TYPE_LABELS: Record<AdminPrincipalType, string> = {
  user: "Utilisateur",
  group: "Groupe",
  servicePrincipal: "Application",
  other: "Autre",
};

/**
 * @param mfa Colonne « MFA » : best-effort, null si l'état MFA n'a pas pu être lu.
 */
export function buildAdminsReport(admins: AdminReportResponse, mfa: MfaReportResponse | null): ReportWorkbook {
  const mfaById = new Map(
    mfa?.supported ? mfa.users.map((r) => [r.id, r.mfaRegistered]) : []
  );
  const mfaOf = (a: AdminAssignment) =>
    a.principalType !== "user" || !mfa?.supported
      ? ""
      : mfaById.has(a.principalId) ? (mfaById.get(a.principalId) ? MFA_ON : MFA_OFF) : "Inconnu";
  const statusOf = (a: AdminAssignment) => accountStatusLabel(a.accountEnabled);
  const kindLabel = (a: AdminAssignment) => (a.kind === "active" ? "Active" : "Éligible (PIM)");

  // Une ligne par compte : rôles regroupés
  const byPrincipal = new Map<string, AdminAssignment[]>();
  for (const a of admins.assignments) {
    // Les groupes portent le rôle mais leurs membres sont listés individuellement
    const list = byPrincipal.get(a.principalId) ?? [];
    list.push(a);
    byPrincipal.set(a.principalId, list);
  }
  const perAccount = [...byPrincipal.values()]
    .map((list) => {
      const a = list[0];
      const roles = [...new Set(list.map((x) => x.roleName))].sort((x, y) => x.localeCompare(y, "fr"));
      const kinds = new Set(list.map(kindLabel));
      const groupsVia = [...new Set(list.map((x) => x.viaGroup).filter((g): g is string => !!g))];
      return {
        nom: a.displayName,
        upn: a.userPrincipalName ?? "",
        typePrincipal: PRINCIPAL_TYPE_LABELS[a.principalType],
        statut: statusOf(a),
        mfa: mfaOf(a),
        critique: list.some((x) => isCriticalRole(x.roleTemplateId)) ? "Oui" : "Non",
        nbRoles: roles.length,
        roles: roles.join(", "),
        attribution: [...kinds].join(" + "),
        via: groupsVia.join(", "),
      };
    })
    .sort((x, y) => y.critique.localeCompare(x.critique) || x.nom.localeCompare(y.nom, "fr"));

  const detail = admins.assignments.map((a) => ({
    nom: a.displayName,
    upn: a.userPrincipalName ?? "",
    typePrincipal: PRINCIPAL_TYPE_LABELS[a.principalType],
    statut: statusOf(a),
    mfa: mfaOf(a),
    role: a.roleName,
    critique: isCriticalRole(a.roleTemplateId) ? "Oui" : "Non",
    attribution: kindLabel(a),
    via: a.viaGroup ?? "",
  }));

  const s = summarizeAdmins(admins.assignments);
  const userRows = perAccount.filter((r) => r.typePrincipal === PRINCIPAL_TYPE_LABELS.user);
  const withoutMfa = userRows.filter((r) => r.mfa === MFA_OFF && r.statut === STATUS_ENABLED).length;

  const baseCols: XlsxColumn[] = [
    { header: "Nom", key: "nom", width: 28 },
    { header: "UPN", key: "upn", width: 34 },
    { header: "Type", key: "typePrincipal", width: 13 },
    ACCOUNT_STATUS_COL,
    { header: "MFA", key: "mfa", width: 10 },
  ];
  return {
    baseName: "rapport-administrateurs",
    sheets: [
      {
        name: "Synthèse",
        columns: [
          { header: "Indicateur", key: "k", width: 52 },
          { header: "Valeur", key: "v", width: 40 },
        ],
        rows: [
          { k: "Comptes utilisateurs administrateurs", v: s.users },
          { k: "  dont administrateurs généraux", v: s.globalAdmins },
          { k: "  dont détenteurs d'un rôle critique", v: s.criticalUsers },
          { k: "  dont comptes désactivés (rôle à retirer)", v: s.disabledUsers },
          { k: "  dont comptes activés sans MFA", v: mfa?.supported ? withoutMfa : "État MFA indisponible" },
          { k: "Applications détenant un rôle", v: s.servicePrincipals },
          { k: "Attributions éligibles (PIM)", v: admins.eligibleSupported ? "Incluses" : "Non lisibles (licence P2 ou permission)" },
          { k: "Rôles critiques", v: "Administrateur général, de rôle privilégié, d'authentification privilégié, de la sécurité, de l'accès conditionnel" },
          { k: "Généré le", v: formatDateTime(admins.generatedAt) },
        ],
      },
      {
        name: "Par compte",
        columns: [
          ...baseCols,
          { header: "Rôle critique", key: "critique", width: 13 },
          { header: "Nb rôles", key: "nbRoles", width: 9 },
          { header: "Rôles", key: "roles", width: 60 },
          { header: "Attribution", key: "attribution", width: 22 },
          { header: "Via groupe", key: "via", width: 28 },
        ],
        rows: perAccount,
      },
      {
        name: "Attributions",
        columns: [
          ...baseCols,
          { header: "Rôle", key: "role", width: 38 },
          { header: "Rôle critique", key: "critique", width: 13 },
          { header: "Attribution", key: "attribution", width: 16 },
          { header: "Via groupe", key: "via", width: 28 },
        ],
        rows: detail,
      },
    ],
    summary:
      `${s.users} administrateur(s), dont ${s.globalAdmins} administrateur(s) général(aux)` +
      (withoutMfa > 0 ? `, ${withoutMfa} sans MFA` : "") +
      (s.disabledUsers > 0 ? `, ${s.disabledUsers} désactivé(s)` : "") + ".",
  };
}
