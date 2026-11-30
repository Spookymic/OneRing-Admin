/**
 * Rapports d'annuaire : membres de groupes / DL, groupes par utilisateur, propriétaires,
 * utilisateurs & licences. Fonctions pures : données chargées par la page → feuilles Excel.
 */

import type { XlsxColumn, XlsxSheet } from "@/lib/xlsx";
import type { M365User } from "@/services/graph/users";
import type { SubscribedSku } from "@/services/graph/licenses";
import { GROUP_TYPE_SHORT, groupTypeOf } from "@/lib/group-kinds";
import { getSkuFriendlyName } from "@/lib/license-names";
import {
  ACCOUNT_STATUS_COL, STATUS_DISABLED,
  accountStatusLabel, accountTypeLabel, buildStatusLookup, disabledSuffix, makeSheetNamer,
  type AccountTypePatterns, type ReportWorkbook,
} from "./common";

// Types de réponse des routes /api/reports/*
export interface ReportMemberDto { id: string; displayName: string; mail: string | null; userPrincipalName: string | null; kind: string; }
export interface MembersEntity { id: string; name: string; type: string; members: ReportMemberDto[]; error?: string; }
export interface OwnerDto { id: string; displayName: string; mail: string | null; }
export interface OwnersEntity { id: string; name: string; type: string; owners: OwnerDto[]; }
export interface UserGroupDto { id: string; displayName: string; mail: string | null; groupTypes: string[]; mailEnabled: boolean; securityEnabled: boolean; }
export interface UserGroupsEntity { id: string; name: string; upn: string; groups: UserGroupDto[]; error?: string; }

// ── Membres de groupes / DL ────────────────────────────────────────

/** `distribution` : rapport « Membres de listes de distribution » ; `groups` : « Membres de groupes ». */
export type MembersReportKind = "distribution" | "groups";

export function buildMembersReport(
  kind: MembersReportKind,
  entities: MembersEntity[],
  users: M365User[],
): ReportWorkbook {
  const statusOf = buildStatusLookup(users);
  // Statut uniquement pour les membres de type utilisateur
  const memberStatus = (m: ReportMemberDto) =>
    m.kind === "Utilisateur" ? statusOf({ id: m.id, upn: m.userPrincipalName, mail: m.mail }) : "";

  const cols: XlsxColumn[] = [
    { header: "Membre", key: "membre", width: 30 },
    { header: "UPN", key: "upn", width: 32 },
    { header: "Email", key: "email", width: 30 },
    { header: "Type membre", key: "kind", width: 16 },
    ACCOUNT_STATUS_COL,
  ];
  const consCols: XlsxColumn[] = [
    { header: kind === "distribution" ? "Liste de distribution" : "Groupe", key: "entite", width: 30 },
    { header: "Type", key: "typeEntite", width: 14 },
    ...cols,
  ];
  const sheetName = makeSheetNamer();
  const consolidated: XlsxSheet = {
    name: "Consolidé",
    columns: consCols,
    rows: entities.flatMap((e) =>
      e.members.map((m) => ({
        entite: e.name, typeEntite: e.type,
        membre: m.displayName, upn: m.userPrincipalName ?? "", email: m.mail ?? "", kind: m.kind,
        statut: memberStatus(m),
      }))
    ),
  };
  const perEntity: XlsxSheet[] = entities.map((e) => ({
    name: sheetName(e.name),
    columns: cols,
    rows: e.members.map((m) => ({
      membre: m.displayName, upn: m.userPrincipalName ?? "", email: m.mail ?? "", kind: m.kind,
      statut: memberStatus(m),
    })),
  }));
  const total = entities.reduce((s, e) => s + e.members.length, 0);
  const disabled = consolidated.rows.filter((r) => r.statut === STATUS_DISABLED).length;
  return {
    baseName: kind === "distribution" ? "rapport-membres-dl" : "rapport-membres-groupes",
    sheets: [consolidated, ...perEntity],
    summary: `${entities.length} entité(s), ${total} membre(s)${disabledSuffix(disabled)}.`,
  };
}

// ── Groupes par utilisateur ────────────────────────────────────────

export function buildUserGroupsReport(entities: UserGroupsEntity[], users: M365User[]): ReportWorkbook {
  const statusOf = buildStatusLookup(users);
  const userStatus = (e: UserGroupsEntity) => statusOf({ id: e.id, upn: e.upn });

  const cols: XlsxColumn[] = [
    { header: "Groupe", key: "groupe", width: 32 },
    { header: "Type", key: "type", width: 14 },
    { header: "Email", key: "email", width: 30 },
  ];
  const sheetName = makeSheetNamer();
  const consolidated: XlsxSheet = {
    name: "Consolidé",
    columns: [
      { header: "Utilisateur", key: "user", width: 28 },
      { header: "UPN", key: "upn", width: 32 },
      ACCOUNT_STATUS_COL,
      ...cols,
    ],
    rows: entities.flatMap((e) =>
      e.groups.map((g) => ({
        user: e.name, upn: e.upn, statut: userStatus(e),
        groupe: g.displayName, type: GROUP_TYPE_SHORT[groupTypeOf(g)], email: g.mail ?? "",
      }))
    ),
  };
  // Feuille par utilisateur : le statut est le même pour toutes les lignes → colonne répétée
  const perEntity: XlsxSheet[] = entities.map((e) => ({
    name: sheetName(e.name || e.upn),
    columns: [...cols, ACCOUNT_STATUS_COL],
    rows: e.groups.map((g) => ({
      groupe: g.displayName, type: GROUP_TYPE_SHORT[groupTypeOf(g)], email: g.mail ?? "", statut: userStatus(e),
    })),
  }));
  const total = entities.reduce((s, e) => s + e.groups.length, 0);
  const disabled = entities.filter((e) => userStatus(e) === STATUS_DISABLED).length;
  return {
    baseName: "rapport-groupes-par-utilisateur",
    sheets: [consolidated, ...perEntity],
    summary: `${entities.length} utilisateur(s), ${total} appartenance(s)${disabledSuffix(disabled)}.`,
  };
}

// ── Propriétaires (tous les groupes/DL) ────────────────────────────

export function buildOwnersReport(entities: OwnersEntity[], users: M365User[]): ReportWorkbook {
  const statusOf = buildStatusLookup(users);
  const ownerStatus = (o: OwnerDto) => statusOf({ id: o.id, mail: o.mail });

  const cols: XlsxColumn[] = [
    { header: "Propriétaire", key: "owner", width: 30 },
    { header: "Email", key: "email", width: 32 },
    ACCOUNT_STATUS_COL,
  ];
  const sheetName = makeSheetNamer();
  const consolidated: XlsxSheet = {
    name: "Consolidé",
    columns: [
      { header: "Groupe / DL", key: "entite", width: 32 },
      { header: "Type", key: "type", width: 14 },
      ...cols,
    ],
    rows: entities.flatMap((e) =>
      e.owners.length === 0
        ? [{ entite: e.name, type: e.type, owner: "(aucun propriétaire)", email: "", statut: "" }]
        : e.owners.map((o) => ({
            entite: e.name, type: e.type, owner: o.displayName, email: o.mail ?? "", statut: ownerStatus(o),
          }))
    ),
  };
  // Une feuille par entité ayant au moins un propriétaire (évite des centaines d'onglets vides)
  const perEntity: XlsxSheet[] = entities
    .filter((e) => e.owners.length > 0)
    .map((e) => ({
      name: sheetName(e.name),
      columns: cols,
      rows: e.owners.map((o) => ({ owner: o.displayName, email: o.mail ?? "", statut: ownerStatus(o) })),
    }));
  const withoutOwner = entities.filter((e) => e.owners.length === 0).length;
  // Groupes dont tous les propriétaires sont désactivés (≈ sans propriétaire effectif)
  const onlyDisabled = entities.filter(
    (e) => e.owners.length > 0 && e.owners.every((o) => ownerStatus(o) === STATUS_DISABLED)
  ).length;
  return {
    baseName: "rapport-proprietaires-groupes",
    sheets: [consolidated, ...perEntity],
    summary:
      `${entities.length} groupe(s), dont ${withoutOwner} sans propriétaire` +
      (onlyDisabled > 0 ? ` et ${onlyDisabled} dont tous les propriétaires sont désactivés` : "") + ".",
  };
}

// ── Utilisateurs & licences ────────────────────────────────────────

export function buildUsersLicensesReport(
  users: M365User[],
  skus: SubscribedSku[],
  patterns: AccountTypePatterns,
): ReportWorkbook {
  const partById = new Map(skus.map((s) => [s.skuId, s.skuPartNumber]));
  const rows = users.map((u) => {
    const licenses = u.assignedLicenses
      .map((l) => getSkuFriendlyName(partById.get(l.skuId) ?? l.skuId))
      .sort((a, b) => a.localeCompare(b, "fr"));
    return {
      nom: u.displayName,
      upn: u.userPrincipalName,
      email: u.mail ?? "",
      type: accountTypeLabel(u, patterns),
      statut: accountStatusLabel(u.accountEnabled),
      dep: u.department ?? "",
      fonction: u.jobTitle ?? "",
      nbLicences: licenses.length,
      licences: licenses.join(", "),
    };
  });
  return {
    baseName: "rapport-utilisateurs-licences",
    sheets: [{
      name: "Utilisateurs & licences",
      columns: [
        { header: "Nom", key: "nom", width: 28 },
        { header: "UPN", key: "upn", width: 32 },
        { header: "Email", key: "email", width: 30 },
        { header: "Type de compte", key: "type", width: 16 },
        ACCOUNT_STATUS_COL,
        { header: "Département", key: "dep", width: 22 },
        { header: "Fonction", key: "fonction", width: 24 },
        { header: "Nb licences", key: "nbLicences", width: 12 },
        { header: "Licences", key: "licences", width: 50 },
      ],
      rows,
    }],
    summary: `${rows.length} compte(s).`,
  };
}
