/**
 * Attributions de rôles Entra via l'API unifiée /roleManagement/directory.
 *
 * - Lecture : définitions de rôles, attributions actives ($expand=principal), éligibles (PIM,
 *   best-effort : licence Entra ID P2 + permission), membres des groupes de rôle.
 *   Fonctionne avec Directory.ReadWrite.All / RoleManagement.Read.Directory.
 * - Écriture : création / suppression d'une attribution directe. Exige la permission déléguée
 *   RoleManagement.ReadWrite.Directory (`roles` dans GRAPH_FEATURES) et un rôle Administrateur
 *   général ou Administrateur de rôle privilégié.
 */
import { graphFetch, graphFetchAll, escapeODataString } from "@/lib/graph";
import { graphStatus } from "@/lib/api-error";
import type {
  RoleAssignmentRow, RoleDefinitionInfo, RoleGroupMember, RolePrincipal, RolePrincipalType,
} from "@/lib/role-management";

const BASE = "/roleManagement/directory";
/** fetch (Node) envoie « Accept-Language: * », que le service PIM rejette (400 CultureNotFoundException). */
const PIM_HEADERS = { headers: { "Accept-Language": "en-US" } };

/** Objet d'annuaire tel que renvoyé par $expand=principal ou getByIds. */
export interface DirectoryPrincipal {
  "@odata.type"?: string;
  id: string;
  displayName?: string | null;
  userPrincipalName?: string | null;
  accountEnabled?: boolean | null;
  isAssignableToRole?: boolean | null;
}

export function principalTypeOf(o: Pick<DirectoryPrincipal, "@odata.type">): RolePrincipalType {
  const t = (o["@odata.type"] ?? "").replace("#microsoft.graph.", "");
  return t === "user" || t === "group" || t === "servicePrincipal" ? t : "other";
}

function toPrincipal(o: DirectoryPrincipal | undefined, fallbackId: string): RolePrincipal {
  const type = o ? principalTypeOf(o) : "other";
  return {
    id: o?.id ?? fallbackId,
    type,
    displayName: o?.displayName ?? fallbackId,
    userPrincipalName: o?.userPrincipalName ?? null,
    accountEnabled: type === "user" ? (o?.accountEnabled ?? null) : null,
    isAssignableToRole: type === "group" ? (o?.isAssignableToRole ?? null) : null,
  };
}

// ── Définitions ──────────────────────────────────────────────────────

export async function listRoleDefinitions(accessToken: string): Promise<RoleDefinitionInfo[]> {
  const defs = await graphFetchAll<{
    id: string; displayName: string; description?: string | null; isBuiltIn?: boolean; isEnabled?: boolean;
  }>(accessToken, `${BASE}/roleDefinitions?$select=id,displayName,description,isBuiltIn,isEnabled`);
  return defs
    .filter((d) => d.isEnabled !== false)
    .map((d) => ({
      id: d.id.toLowerCase(),
      displayName: d.displayName,
      description: d.description ?? null,
      isBuiltIn: d.isBuiltIn ?? true,
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName, "fr"));
}

export async function getRoleDefinition(accessToken: string, id: string): Promise<RoleDefinitionInfo> {
  const d = await graphFetch<{ id: string; displayName: string; description?: string | null; isBuiltIn?: boolean }>(
    accessToken,
    `${BASE}/roleDefinitions/${encodeURIComponent(id)}?$select=id,displayName,description,isBuiltIn`
  );
  return { id: d.id.toLowerCase(), displayName: d.displayName, description: d.description ?? null, isBuiltIn: d.isBuiltIn ?? true };
}

// ── Attributions actives ─────────────────────────────────────────────

export interface ActiveAssignment {
  id: string;
  principalId: string;
  roleDefinitionId: string;
  directoryScopeId: string;
  principal?: DirectoryPrincipal;
}

/** Attributions actives, avec leur principal. Filtrables par rôle ou par principal. */
export async function listActiveAssignments(
  accessToken: string,
  filter: { roleDefinitionId?: string; principalId?: string } = {}
): Promise<ActiveAssignment[]> {
  const clauses = [
    filter.roleDefinitionId && `roleDefinitionId eq '${escapeODataString(filter.roleDefinitionId)}'`,
    filter.principalId && `principalId eq '${escapeODataString(filter.principalId)}'`,
  ].filter(Boolean);
  const query = clauses.length ? `&$filter=${encodeURIComponent(clauses.join(" and "))}` : "";
  return graphFetchAll<ActiveAssignment>(accessToken, `${BASE}/roleAssignments?$expand=principal${query}`);
}

export async function getActiveAssignment(accessToken: string, id: string): Promise<ActiveAssignment> {
  return graphFetch<ActiveAssignment>(accessToken, `${BASE}/roleAssignments/${encodeURIComponent(id)}?$expand=principal`);
}

/** Crée une attribution active permanente à l'échelle du tenant. Renvoie son id. */
export async function createRoleAssignment(
  accessToken: string,
  input: { principalId: string; roleDefinitionId: string; directoryScopeId?: string }
): Promise<{ id: string }> {
  const created = await graphFetch<{ id: string }>(accessToken, `${BASE}/roleAssignments`, {
    method: "POST",
    body: JSON.stringify({
      principalId: input.principalId,
      roleDefinitionId: input.roleDefinitionId,
      directoryScopeId: input.directoryScopeId ?? "/",
    }),
  });
  return { id: created.id };
}

export async function deleteRoleAssignment(accessToken: string, id: string): Promise<void> {
  await graphFetch(accessToken, `${BASE}/roleAssignments/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/**
 * Ids des attributions actives issues d'une activation PIM (assignmentType « Activated »), avec
 * leur fin. Best-effort : ensemble vide sans licence P2 ou sans permission.
 */
async function listPimActivations(accessToken: string): Promise<Map<string, string | null>> {
  try {
    const instances = await graphFetchAll<{ roleAssignmentOriginId?: string | null; assignmentType?: string | null; endDateTime?: string | null }>(
      accessToken,
      `${BASE}/roleAssignmentScheduleInstances?$select=roleAssignmentOriginId,assignmentType,endDateTime`,
      PIM_HEADERS
    );
    return new Map(
      instances
        .filter((i) => i.assignmentType === "Activated" && i.roleAssignmentOriginId)
        .map((i) => [i.roleAssignmentOriginId as string, i.endDateTime ?? null])
    );
  } catch {
    return new Map();
  }
}

// ── Attributions éligibles (PIM) ─────────────────────────────────────

export interface EligibilityInstance {
  id: string;
  principalId: string;
  roleDefinitionId: string;
  directoryScopeId?: string | null;
  endDateTime?: string | null;
}

/**
 * Instances d'éligibilité PIM. Null si non lisibles (403/400 : licence Entra ID P2 ou permission
 * RoleEligibilitySchedule.Read.Directory absente).
 */
export async function listEligibilityInstances(
  accessToken: string,
  filter: { principalId?: string } = {}
): Promise<EligibilityInstance[] | null> {
  const query = filter.principalId
    ? `&$filter=${encodeURIComponent(`principalId eq '${escapeODataString(filter.principalId)}'`)}`
    : "";
  try {
    return await graphFetchAll<EligibilityInstance>(
      accessToken,
      `${BASE}/roleEligibilityScheduleInstances?$select=id,principalId,roleDefinitionId,directoryScopeId,endDateTime${query}`,
      PIM_HEADERS
    );
  } catch (error) {
    const status = graphStatus(error);
    if (status === 403 || status === 400) return null;
    throw error;
  }
}

/** Résout des objets d'annuaire (utilisateurs, groupes, applications) par lots de 1000. */
export async function resolvePrincipals(accessToken: string, ids: string[]): Promise<Map<string, DirectoryPrincipal>> {
  const unique = [...new Set(ids)];
  const resolved = new Map<string, DirectoryPrincipal>();
  for (let i = 0; i < unique.length; i += 1000) {
    const data = await graphFetch<{ value: DirectoryPrincipal[] }>(accessToken, "/directoryObjects/getByIds", {
      method: "POST",
      body: JSON.stringify({ ids: unique.slice(i, i + 1000), types: ["user", "group", "servicePrincipal"] }),
    });
    for (const o of data.value ?? []) resolved.set(o.id, o);
  }
  return resolved;
}

// ── Groupes de rôle ──────────────────────────────────────────────────

export interface RoleGroupInfo {
  id: string;
  displayName: string;
  isAssignableToRole: boolean;
}

export async function getRoleGroup(accessToken: string, groupId: string): Promise<RoleGroupInfo> {
  const g = await graphFetch<{ id: string; displayName?: string | null; isAssignableToRole?: boolean | null }>(
    accessToken,
    `/groups/${encodeURIComponent(groupId)}?$select=id,displayName,isAssignableToRole`
  );
  return { id: g.id, displayName: g.displayName ?? g.id, isAssignableToRole: g.isAssignableToRole === true };
}

/**
 * Membres directs (utilisateurs) d'un groupe de rôle. Les groupes attribuables à un rôle
 * n'acceptent pas de groupes imbriqués : les membres directs sont les détenteurs du rôle.
 */
export async function listRoleGroupMembers(accessToken: string, groupId: string): Promise<RoleGroupMember[]> {
  const members = await graphFetchAll<DirectoryPrincipal>(
    accessToken,
    `/groups/${encodeURIComponent(groupId)}/members/microsoft.graph.user?$select=id,displayName,userPrincipalName,accountEnabled&$top=999`
  );
  return members
    .map((m) => ({
      id: m.id,
      displayName: m.displayName ?? m.id,
      userPrincipalName: m.userPrincipalName ?? null,
      accountEnabled: m.accountEnabled ?? null,
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName, "fr"));
}

/** Noms des rôles portés par un groupe (actifs, puis éligibles en best-effort). */
export async function listGroupRoles(
  accessToken: string,
  groupId: string
): Promise<{ roleDefinitionId: string; status: "active" | "eligible" }[]> {
  const active = await listActiveAssignments(accessToken, { principalId: groupId });
  const eligible = (await listEligibilityInstances(accessToken, { principalId: groupId })) ?? [];
  return [
    ...active.map((a) => ({ roleDefinitionId: a.roleDefinitionId.toLowerCase(), status: "active" as const })),
    ...eligible.map((e) => ({ roleDefinitionId: e.roleDefinitionId.toLowerCase(), status: "eligible" as const })),
  ];
}

// ── Assemblage ───────────────────────────────────────────────────────

/** Ajoute les membres des groupes porteurs, en un appel par groupe distinct. */
async function withGroupMembers(accessToken: string, rows: RoleAssignmentRow[]): Promise<RoleAssignmentRow[]> {
  const cache = new Map<string, Promise<RoleGroupMember[]>>();
  return Promise.all(
    rows.map(async (row) => {
      if (row.principal.type !== "group") return row;
      let p = cache.get(row.principal.id);
      if (!p) {
        p = listRoleGroupMembers(accessToken, row.principal.id).catch(() => []);
        cache.set(row.principal.id, p);
      }
      return { ...row, members: await p };
    })
  );
}

function activeRows(
  assignments: ActiveAssignment[],
  roleNames: Map<string, string>,
  activations: Map<string, string | null>
): RoleAssignmentRow[] {
  return assignments.map((a) => {
    const roleDefinitionId = a.roleDefinitionId.toLowerCase();
    return {
      id: a.id,
      roleDefinitionId,
      roleName: roleNames.get(roleDefinitionId) ?? roleDefinitionId,
      status: "active",
      activatedViaPim: activations.has(a.id),
      directoryScopeId: a.directoryScopeId ?? "/",
      principal: toPrincipal(a.principal, a.principalId),
      members: null,
      endDateTime: activations.get(a.id) ?? null,
    };
  });
}

/**
 * Attributions ACTIVES d'un rôle (avec membres des groupes), pour les contrôles de sécurité côté
 * serveur (règle du dernier administrateur général).
 */
export async function listActiveRoleRows(accessToken: string, roleDefinitionId: string): Promise<RoleAssignmentRow[]> {
  const assignments = await listActiveAssignments(accessToken, { roleDefinitionId });
  return withGroupMembers(accessToken, activeRows(assignments, new Map(), new Map()));
}

/** Vue complète de l'écran Rôles (hors `canManage` / `currentUserId`, ajoutés par la route). */
export async function getRoleAssignmentsOverview(
  accessToken: string
): Promise<{ definitions: RoleDefinitionInfo[]; assignments: RoleAssignmentRow[]; eligibleSupported: boolean }> {
  const [definitions, active, eligible, activations] = await Promise.all([
    listRoleDefinitions(accessToken),
    listActiveAssignments(accessToken),
    listEligibilityInstances(accessToken),
    listPimActivations(accessToken),
  ]);
  const roleNames = new Map(definitions.map((d) => [d.id, d.displayName]));

  const eligiblePrincipals = eligible?.length
    ? await resolvePrincipals(accessToken, eligible.map((e) => e.principalId))
    : new Map<string, DirectoryPrincipal>();
  const eligibleRows: RoleAssignmentRow[] = (eligible ?? []).map((e) => {
    const roleDefinitionId = e.roleDefinitionId.toLowerCase();
    return {
      id: e.id,
      roleDefinitionId,
      roleName: roleNames.get(roleDefinitionId) ?? roleDefinitionId,
      status: "eligible",
      activatedViaPim: false,
      directoryScopeId: e.directoryScopeId ?? "/",
      principal: toPrincipal(eligiblePrincipals.get(e.principalId), e.principalId),
      members: null,
      endDateTime: e.endDateTime ?? null,
    };
  });

  const assignments = await withGroupMembers(accessToken, [
    ...activeRows(active, roleNames, activations),
    ...eligibleRows,
  ]);
  return { definitions, assignments, eligibleSupported: eligible !== null };
}

/** Id du compte connecté. */
export async function getMyId(accessToken: string): Promise<string | null> {
  try {
    return (await graphFetch<{ id: string }>(accessToken, "/me?$select=id")).id;
  } catch {
    return null;
  }
}
