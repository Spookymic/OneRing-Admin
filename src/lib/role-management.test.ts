import { describe, it, expect } from "vitest";
import { GLOBAL_ADMIN_TEMPLATE_ID } from "@/lib/identity-reports";
import { ROLE } from "@/lib/admin-roles";
import {
  LAST_GLOBAL_ADMIN_MESSAGE,
  activeGlobalAdminsAfter, assignmentModeLabel, assignmentStatusLabel, checkGlobalAdminRemoval,
  countByFilter, groupByAccount, groupByRole, isRemovableDirect, matchesRoleFilter, matchesRoleSearch,
  type RoleAssignmentRow, type RolePrincipal,
} from "./role-management";

const READER = "f2ef992c-3afb-46b9-b7cf-a126ee74c451";
const GA = GLOBAL_ADMIN_TEMPLATE_ID;

const user = (id: string, p: Partial<RolePrincipal> = {}): RolePrincipal => ({
  id, type: "user", displayName: id, userPrincipalName: `${id}@contoso.fr`, accountEnabled: true, isAssignableToRole: null, ...p,
});
const group = (id: string): RolePrincipal => ({
  id, type: "group", displayName: `Groupe ${id}`, userPrincipalName: null, accountEnabled: null, isAssignableToRole: true,
});

function row(p: Partial<RoleAssignmentRow> & Pick<RoleAssignmentRow, "id">): RoleAssignmentRow {
  return {
    roleDefinitionId: READER, roleName: "Lecteur général", status: "active", activatedViaPim: false,
    directoryScopeId: "/", principal: user("alice"), members: null, endDateTime: null,
    ...p,
  };
}

const gaRow = (id: string, p: Partial<RoleAssignmentRow> = {}) =>
  row({ id, roleDefinitionId: GA, roleName: "Administrateur général", ...p });

const member = (id: string, accountEnabled: boolean | null = true) => ({
  id, displayName: id, userPrincipalName: `${id}@contoso.fr`, accountEnabled,
});

const sample: RoleAssignmentRow[] = [
  gaRow("a1", { principal: user("alice") }),
  row({ id: "a2", principal: user("bruno") }),
  row({ id: "a3", principal: group("g1"), members: [member("chloe"), member("alice")] }),
  row({ id: "e1", status: "eligible", principal: user("david") }),
  row({ id: "a4", roleDefinitionId: "custom", roleName: "Rôle perso", principal: { ...user("sp1"), type: "servicePrincipal", accountEnabled: null } }),
];

describe("groupByRole", () => {
  const roles = groupByRole(sample, [{ id: READER, displayName: "Global Reader (nom de définition)", description: "Lecture", isBuiltIn: true }]);

  it("regroupe par rôle, critiques d'abord", () => {
    expect(roles.map((r) => r.roleDefinitionId)).toEqual([GA, READER, "custom"]);
    expect(roles[0].critical).toBe(true);
    expect(roles[1].critical).toBe(false);
  });

  it("compte direct / via groupe / éligible et les détenteurs distincts", () => {
    const reader = roles[1];
    expect(reader).toMatchObject({ direct: 1, viaGroup: 1, eligible: 1, holders: 4 });
    expect(reader.roleName).toBe("Global Reader (nom de définition)");
    expect(reader.description).toBe("Lecture");
  });

  it("trie les attributions : actives directes, groupes, puis éligibles", () => {
    expect(roles[1].assignments.map((a) => a.id)).toEqual(["a2", "a3", "e1"]);
  });
});

describe("groupByAccount", () => {
  const accounts = groupByAccount(sample);

  it("liste les utilisateurs directs et les membres des groupes, pas les groupes", () => {
    expect(accounts.map((a) => a.id).sort()).toEqual(["alice", "bruno", "chloe", "david", "sp1"]);
  });

  it("indique le groupe d'héritage et place les comptes critiques en tête", () => {
    expect(accounts[0].id).toBe("alice");
    expect(accounts[0].critical).toBe(true);
    const alice = accounts[0].roles;
    expect(alice.map((r) => [r.roleName, r.viaGroup?.displayName ?? null])).toEqual([
      ["Administrateur général", null],
      ["Lecteur général", "Groupe g1"],
    ]);
  });
});

describe("filtres et recherche", () => {
  it("compte chaque filtre", () => {
    expect(countByFilter(sample)).toEqual({ all: 5, direct: 3, group: 1, eligible: 1, critical: 1 });
  });

  it("« Directs » et « Groupes de rôle » ne retiennent que les actives", () => {
    const eligibleGroup = row({ id: "e2", status: "eligible", principal: group("g2") });
    expect(matchesRoleFilter(eligibleGroup, "group")).toBe(false);
    expect(matchesRoleFilter(eligibleGroup, "eligible")).toBe(true);
  });

  it("recherche dans le rôle, le principal et les membres du groupe", () => {
    expect(matchesRoleSearch(sample[2], "chloe@")).toBe(true);
    expect(matchesRoleSearch(sample[2], "LECTEUR")).toBe(true);
    expect(matchesRoleSearch(sample[2], "zzz")).toBe(false);
    expect(matchesRoleSearch(sample[2], "  ")).toBe(true);
  });
});

describe("libellés et attributions retirables", () => {
  it("libelle le mode et l'état", () => {
    expect(assignmentModeLabel(sample[0])).toBe("Direct");
    expect(assignmentModeLabel(sample[2])).toBe("Groupe de rôle : Groupe g1");
    expect(assignmentStatusLabel(sample[3])).toBe("Éligible (PIM)");
    expect(assignmentStatusLabel({ status: "active", activatedViaPim: true })).toBe("Active (activée via PIM)");
  });

  it("seules les attributions directes actives non PIM sont retirables", () => {
    expect(isRemovableDirect(sample[0])).toBe(true);
    expect(isRemovableDirect(sample[2])).toBe(false); // groupe
    expect(isRemovableDirect(sample[3])).toBe(false); // éligible
    expect(isRemovableDirect(row({ id: "x", activatedViaPim: true }))).toBe(false);
  });
});

describe("règle du dernier administrateur général", () => {
  it("refuse le retrait de la dernière attribution active", () => {
    const rows = [gaRow("a1"), gaRow("e1", { status: "eligible", principal: user("bruno") })];
    expect(checkGlobalAdminRemoval(rows, { kind: "removeAssignment", assignmentId: "a1" })).toBe(LAST_GLOBAL_ADMIN_MESSAGE);
  });

  it("autorise le retrait s'il reste un autre administrateur général actif", () => {
    const rows = [gaRow("a1"), gaRow("a2", { principal: user("bruno") })];
    expect(checkGlobalAdminRemoval(rows, { kind: "removeAssignment", assignmentId: "a1" })).toBeNull();
  });

  it("ne compte ni les comptes désactivés ni les éligibles", () => {
    const rows = [
      gaRow("a1"),
      gaRow("a2", { principal: user("bruno", { accountEnabled: false }) }),
      gaRow("e1", { status: "eligible", principal: user("chloe") }),
    ];
    expect(checkGlobalAdminRemoval(rows, { kind: "removeAssignment", assignmentId: "a1" })).toBe(LAST_GLOBAL_ADMIN_MESSAGE);
  });

  it("compte les membres d'un groupe de rôle et contrôle leur retrait", () => {
    const rows = [gaRow("g", { principal: group("g1"), members: [member("alice")] })];
    expect(activeGlobalAdminsAfter(rows)).toEqual(new Set(["alice"]));
    expect(checkGlobalAdminRemoval(rows, { kind: "removeMember", groupId: "g1", userId: "alice" })).toBe(LAST_GLOBAL_ADMIN_MESSAGE);
    expect(checkGlobalAdminRemoval([...rows, gaRow("a1", { principal: user("bruno") })], { kind: "removeMember", groupId: "g1", userId: "alice" })).toBeNull();
  });

  it("un même compte direct et via groupe reste administrateur après un seul retrait", () => {
    const rows = [gaRow("a1"), gaRow("g", { principal: group("g1"), members: [member("alice")] })];
    expect(checkGlobalAdminRemoval(rows, { kind: "removeAssignment", assignmentId: "a1" })).toBeNull();
  });

  it("ignore les autres rôles et un tenant déjà sans administrateur général actif", () => {
    const rows = [row({ id: "r1", roleDefinitionId: ROLE.PRIVILEGED_ROLE_ADMIN })];
    expect(checkGlobalAdminRemoval(rows, { kind: "removeAssignment", assignmentId: "r1" })).toBeNull();
  });
});
