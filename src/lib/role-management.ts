/**
 * Écran « Rôles » : attributions de rôles Entra (API unifiée /roleManagement/directory).
 * Types partagés client/serveur + fonctions pures (regroupements, filtres, règle de sécurité).
 *
 * Deux modes d'attribution :
 * - direct : le rôle est attribué à un utilisateur ou à une application ;
 * - groupe de rôle : le rôle est attribué à un groupe attribuable à un rôle (`isAssignableToRole`),
 *   dont les membres héritent.
 * Deux états : active, ou éligible (PIM, activable à la demande ; lecture seule ici).
 */

import { GLOBAL_ADMIN_TEMPLATE_ID, isCriticalRole } from "@/lib/identity-reports";

export { isCriticalRole };

export type RolePrincipalType = "user" | "group" | "servicePrincipal" | "other";
export type RoleAssignmentStatus = "active" | "eligible";

export interface RolePrincipal {
  id: string;
  type: RolePrincipalType;
  displayName: string;
  userPrincipalName: string | null;
  /** Comptes utilisateurs uniquement (null sinon ou si inconnu). */
  accountEnabled: boolean | null;
  /** Groupes uniquement : groupe attribuable à un rôle. */
  isAssignableToRole: boolean | null;
}

export interface RoleGroupMember {
  id: string;
  displayName: string;
  userPrincipalName: string | null;
  accountEnabled: boolean | null;
}

export interface RoleAssignmentRow {
  /** Id de l'attribution active (roleAssignments) ou de l'instance d'éligibilité PIM. */
  id: string;
  /** Id de la définition de rôle, en minuscules (= roleTemplateId pour les rôles intégrés). */
  roleDefinitionId: string;
  roleName: string;
  status: RoleAssignmentStatus;
  /** Attribution active issue d'une activation PIM (temporaire, non retirable ici). */
  activatedViaPim: boolean;
  /** Portée : "/" pour le tenant, sinon unité administrative ou objet. */
  directoryScopeId: string;
  principal: RolePrincipal;
  /** Membres directs du groupe porteur (principal de type groupe), sinon null. */
  members: RoleGroupMember[] | null;
  /** Fin de l'attribution (éligibilité ou activation PIM), null si permanente ou inconnue. */
  endDateTime: string | null;
}

export interface RoleDefinitionInfo {
  /** En minuscules. */
  id: string;
  displayName: string;
  description: string | null;
  isBuiltIn: boolean;
}

export interface RolesResponse {
  definitions: RoleDefinitionInfo[];
  assignments: RoleAssignmentRow[];
  /** Faux si les attributions éligibles (PIM) n'ont pas pu être lues (licence P2 ou permission). */
  eligibleSupported: boolean;
  /** Le compte connecté peut modifier les attributions (Administrateur général ou de rôle privilégié). */
  canManage: boolean;
  /** Id du compte connecté (avertissement quand on modifie son propre compte). */
  currentUserId: string | null;
  generatedAt: string;
}

export const ROLE_PRINCIPAL_TYPE_LABELS: Record<RolePrincipalType, string> = {
  user: "Utilisateur",
  group: "Groupe de rôle",
  servicePrincipal: "Application",
  other: "Autre",
};

/** Mode d'attribution : direct (utilisateur, application) ou via un groupe de rôle. */
export const isGroupAssignment = (a: Pick<RoleAssignmentRow, "principal">) => a.principal.type === "group";

/** Attribution directe active retirable depuis l'écran (pas d'activation PIM, pas de groupe). */
export const isRemovableDirect = (a: RoleAssignmentRow) =>
  a.status === "active" && !a.activatedViaPim && !isGroupAssignment(a);

export const isGlobalAdminRole = (roleDefinitionId: string) =>
  roleDefinitionId.toLowerCase() === GLOBAL_ADMIN_TEMPLATE_ID;

// ── Vue par rôle ─────────────────────────────────────────────────────

export interface RoleSummary {
  roleDefinitionId: string;
  roleName: string;
  description: string | null;
  critical: boolean;
  /** Attributions actives directes (utilisateurs, applications). */
  direct: number;
  /** Attributions actives à des groupes de rôle. */
  viaGroup: number;
  /** Attributions éligibles (PIM), tous modes confondus. */
  eligible: number;
  /** Utilisateurs distincts détenant le rôle (actif ou éligible, direct ou hérité). */
  holders: number;
  assignments: RoleAssignmentRow[];
}

const byName = (a: string, b: string) => a.localeCompare(b, "fr");

/** Ids des utilisateurs détenant une attribution (le principal lui-même, ou les membres du groupe). */
function holderIds(a: RoleAssignmentRow): string[] {
  if (a.principal.type === "group") return (a.members ?? []).map((m) => m.id);
  return [a.principal.id];
}

/** Rôles ayant au moins une attribution, critiques d'abord puis par nom. */
export function groupByRole(assignments: RoleAssignmentRow[], definitions: RoleDefinitionInfo[] = []): RoleSummary[] {
  const defs = new Map(definitions.map((d) => [d.id.toLowerCase(), d]));
  const roles = new Map<string, RoleAssignmentRow[]>();
  for (const a of assignments) {
    const key = a.roleDefinitionId.toLowerCase();
    const list = roles.get(key) ?? [];
    list.push(a);
    roles.set(key, list);
  }
  return [...roles.entries()]
    .map(([id, list]): RoleSummary => {
      const def = defs.get(id);
      return {
        roleDefinitionId: id,
        roleName: def?.displayName ?? list[0].roleName,
        description: def?.description ?? null,
        critical: isCriticalRole(id),
        direct: list.filter((a) => a.status === "active" && !isGroupAssignment(a)).length,
        viaGroup: list.filter((a) => a.status === "active" && isGroupAssignment(a)).length,
        eligible: list.filter((a) => a.status === "eligible").length,
        holders: new Set(list.flatMap(holderIds)).size,
        assignments: [...list].sort(
          (x, y) =>
            Number(x.status === "eligible") - Number(y.status === "eligible") ||
            Number(isGroupAssignment(x)) - Number(isGroupAssignment(y)) ||
            byName(x.principal.displayName, y.principal.displayName)
        ),
      };
    })
    .sort((x, y) => Number(y.critical) - Number(x.critical) || byName(x.roleName, y.roleName));
}

// ── Vue par compte ───────────────────────────────────────────────────

export interface AccountRole {
  assignmentId: string;
  roleDefinitionId: string;
  roleName: string;
  status: RoleAssignmentStatus;
  /** Groupe de rôle par lequel le compte hérite du rôle, sinon null (attribution directe). */
  viaGroup: { id: string; displayName: string } | null;
  critical: boolean;
}

export interface AccountSummary {
  id: string;
  type: RolePrincipalType;
  displayName: string;
  userPrincipalName: string | null;
  accountEnabled: boolean | null;
  critical: boolean;
  roles: AccountRole[];
}

/**
 * Comptes (utilisateurs, applications) détenant au moins un rôle, directement ou via un groupe de
 * rôle. Les groupes eux-mêmes ne sont pas listés : leurs membres le sont.
 */
export function groupByAccount(assignments: RoleAssignmentRow[]): AccountSummary[] {
  const accounts = new Map<string, AccountSummary>();
  const add = (
    who: Omit<AccountSummary, "roles" | "critical">,
    a: RoleAssignmentRow,
    viaGroup: AccountRole["viaGroup"]
  ) => {
    const acc = accounts.get(who.id) ?? { ...who, critical: false, roles: [] };
    const critical = isCriticalRole(a.roleDefinitionId);
    acc.roles.push({
      assignmentId: a.id,
      roleDefinitionId: a.roleDefinitionId,
      roleName: a.roleName,
      status: a.status,
      viaGroup,
      critical,
    });
    acc.critical ||= critical;
    accounts.set(who.id, acc);
  };
  for (const a of assignments) {
    if (a.principal.type === "group") {
      const via = { id: a.principal.id, displayName: a.principal.displayName };
      for (const m of a.members ?? []) add({ ...m, type: "user" }, a, via);
    } else {
      const p = a.principal;
      add(
        { id: p.id, type: p.type, displayName: p.displayName, userPrincipalName: p.userPrincipalName, accountEnabled: p.accountEnabled },
        a,
        null
      );
    }
  }
  for (const acc of accounts.values()) {
    acc.roles.sort((x, y) => Number(y.critical) - Number(x.critical) || byName(x.roleName, y.roleName));
  }
  return [...accounts.values()].sort(
    (x, y) => Number(y.critical) - Number(x.critical) || byName(x.displayName, y.displayName)
  );
}

// ── Filtres ──────────────────────────────────────────────────────────

export type RoleFilter = "all" | "direct" | "group" | "eligible" | "critical";

/** Une attribution correspond-elle au filtre ? « Directs » et « Groupes de rôle » : actives. */
export function matchesRoleFilter(a: RoleAssignmentRow, filter: RoleFilter): boolean {
  switch (filter) {
    case "all": return true;
    case "direct": return a.status === "active" && !isGroupAssignment(a);
    case "group": return a.status === "active" && isGroupAssignment(a);
    case "eligible": return a.status === "eligible";
    case "critical": return isCriticalRole(a.roleDefinitionId);
  }
}

/** Recherche plein texte : rôle, principal, UPN, membres du groupe. */
export function matchesRoleSearch(a: RoleAssignmentRow, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [
    a.roleName,
    a.principal.displayName,
    a.principal.userPrincipalName,
    ...(a.members ?? []).flatMap((m) => [m.displayName, m.userPrincipalName]),
  ].some((v) => (v ?? "").toLowerCase().includes(q));
}

export function countByFilter(assignments: RoleAssignmentRow[]): Record<RoleFilter, number> {
  const count = (f: RoleFilter) => assignments.filter((a) => matchesRoleFilter(a, f)).length;
  return {
    all: assignments.length,
    direct: count("direct"),
    group: count("group"),
    eligible: count("eligible"),
    critical: count("critical"),
  };
}

// ── Règle de sécurité : dernier administrateur général ───────────────

export type RoleChange =
  | { kind: "removeAssignment"; assignmentId: string }
  | { kind: "removeMember"; groupId: string; userId: string };

/**
 * Comptes utilisateurs activés détenant le rôle Administrateur général par une attribution
 * ACTIVE (directe ou via un groupe de rôle), après application éventuelle d'un retrait.
 */
export function activeGlobalAdminsAfter(assignments: RoleAssignmentRow[], change?: RoleChange): Set<string> {
  const ids = new Set<string>();
  for (const a of assignments) {
    if (a.status !== "active" || !isGlobalAdminRole(a.roleDefinitionId)) continue;
    if (change?.kind === "removeAssignment" && a.id === change.assignmentId) continue;
    if (a.principal.type === "group") {
      for (const m of a.members ?? []) {
        if (change?.kind === "removeMember" && change.groupId === a.principal.id && change.userId === m.id) continue;
        if (m.accountEnabled !== false) ids.add(m.id);
      }
    } else if (a.principal.type === "user" && a.principal.accountEnabled !== false) {
      ids.add(a.principal.id);
    }
  }
  return ids;
}

export const LAST_GLOBAL_ADMIN_MESSAGE =
  "Opération refusée : elle retirerait la dernière attribution active « Administrateur général » " +
  "d'un compte activé. Attribuez d'abord le rôle à un autre compte.";

/**
 * Message de refus si le retrait laisserait le tenant sans administrateur général actif
 * (compte utilisateur activé), sinon null. Sans effet si le tenant n'en a déjà aucun.
 */
export function checkGlobalAdminRemoval(assignments: RoleAssignmentRow[], change: RoleChange): string | null {
  const before = activeGlobalAdminsAfter(assignments);
  if (before.size === 0) return null;
  return activeGlobalAdminsAfter(assignments, change).size === 0 ? LAST_GLOBAL_ADMIN_MESSAGE : null;
}

/** Libellé du mode d'attribution pour l'affichage et l'export. */
export function assignmentModeLabel(a: RoleAssignmentRow): string {
  return isGroupAssignment(a) ? `Groupe de rôle : ${a.principal.displayName}` : "Direct";
}

export function assignmentStatusLabel(a: Pick<RoleAssignmentRow, "status" | "activatedViaPim">): string {
  if (a.status === "eligible") return "Éligible (PIM)";
  return a.activatedViaPim ? "Active (activée via PIM)" : "Active";
}

/** Message lisible pour les refus de /api/roles/*. */
export function roleErrorMessage(message: string): string {
  if (message === "roles_forbidden") {
    return "Droits insuffisants : rôle Administrateur général ou Administrateur de rôle privilégié requis.";
  }
  return message;
}

/** Message d'un refus Graph (403) sur une écriture de rôle. */
export const ROLE_WRITE_FORBIDDEN_MESSAGE =
  "Microsoft Graph a refusé l'opération (403). Elle exige la permission déléguée " +
  "RoleManagement.ReadWrite.Directory : ajoutez « roles » à GRAPH_FEATURES, accordez le consentement " +
  "administrateur puis reconnectez-vous. Le compte connecté doit aussi être Administrateur général " +
  "ou Administrateur de rôle privilégié.";
