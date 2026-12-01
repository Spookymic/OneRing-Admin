"use client";

import { Fragment, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Plus, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FilterChip } from "@/components/ui/filter-chip";
import { Notice } from "@/components/ui/notice";
import { EmptyRow, LoadingRow } from "@/components/ui/table-state-rows";
import { ExportButton } from "@/components/ui/export-button";
import { SortableHead } from "@/components/ui/sortable-head";
import { RoleAssignmentList } from "@/components/roles/role-assignment-list";
import { RoleChangeDialog, type RoleChangeRequest } from "@/components/roles/role-change-dialog";
import { rolesQuery } from "@/hooks/use-roles";
import { useSort } from "@/lib/use-sort";
import { formatDateTime, timeAgo } from "@/lib/format";
import {
  ROLE_PRINCIPAL_TYPE_LABELS, assignmentModeLabel, assignmentStatusLabel, countByFilter, groupByAccount,
  groupByRole, isCriticalRole, matchesRoleFilter, matchesRoleSearch,
  type AccountSummary, type RoleAssignmentRow, type RoleFilter, type RoleGroupMember, type RoleSummary,
} from "@/lib/role-management";

type View = "role" | "account";
type RoleSortCol = "role" | "direct" | "group" | "eligible" | "holders";
type AccountSortCol = "name" | "type" | "roles";

const CRITICAL_BADGE =
  "inline-block rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-800 dark:bg-red-950 dark:text-red-300";

const roleSortValue = (r: RoleSummary, col: RoleSortCol) =>
  col === "role" ? r.roleName : col === "direct" ? r.direct : col === "group" ? r.viaGroup : col === "eligible" ? r.eligible : r.holders;

const accountSortValue = (a: AccountSummary, col: AccountSortCol) =>
  col === "name" ? a.displayName : col === "type" ? ROLE_PRINCIPAL_TYPE_LABELS[a.type] : a.roles.length;

export default function RolesPage() {
  const [view, setView] = useState<View>("role");
  const [filter, setFilter] = useState<RoleFilter>("all");
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [change, setChange] = useState<RoleChangeRequest | null>(null);
  const { data, isLoading, error, refetch, isFetching } = useQuery(rolesQuery);

  const all = useMemo(() => data?.assignments ?? [], [data]);
  const counts = useMemo(() => countByFilter(all), [all]);
  const visible = useMemo(
    () => all.filter((a) => matchesRoleFilter(a, filter) && matchesRoleSearch(a, search)),
    [all, filter, search]
  );
  const roles = useMemo(() => groupByRole(visible, data?.definitions ?? []), [visible, data]);
  const accounts = useMemo(() => groupByAccount(visible), [visible]);

  const roleSort = useSort(roles, roleSortValue);
  const accountSort = useSort(accounts, accountSortValue);

  const canManage = data?.canManage ?? false;
  const currentUserId = data?.currentUserId ?? null;

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const listProps = {
    canManage,
    currentUserId,
    onRemoveDirect: (assignment: RoleAssignmentRow) => setChange({ kind: "removeDirect", assignment }),
    onAddMember: (group: RoleAssignmentRow) => setChange({ kind: "addMember", group }),
    onRemoveMember: (group: RoleAssignmentRow, member: RoleGroupMember) => setChange({ kind: "removeMember", group, member }),
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <h2 className="text-2xl font-bold">Rôles Entra</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{visible.length} / {all.length} attribution(s)</Badge>
          {canManage && (
            <Button size="sm" onClick={() => setChange({ kind: "addDirect" })}>
              <Plus className="h-4 w-4 mr-1" />Ajouter une attribution directe
            </Button>
          )}
          <ExportButton
            fileBase="onering-roles-entra"
            disabled={!data}
            sheets={() => [
              {
                name: "Par rôle",
                columns: [
                  { header: "Rôle", key: "role", width: 40 },
                  { header: "Critique", key: "critical", width: 10 },
                  { header: "Directes actives", key: "direct", width: 15 },
                  { header: "Via groupe actives", key: "group", width: 17 },
                  { header: "Éligibles (PIM)", key: "eligible", width: 15 },
                  { header: "Détenteurs", key: "holders", width: 12 },
                ],
                rows: roleSort.sorted.map((r) => ({
                  role: r.roleName, critical: r.critical ? "Oui" : "Non",
                  direct: r.direct, group: r.viaGroup, eligible: r.eligible, holders: r.holders,
                })),
              },
              {
                name: "Attributions",
                columns: [
                  { header: "Rôle", key: "role", width: 38 },
                  { header: "Critique", key: "critical", width: 10 },
                  { header: "Principal", key: "principal", width: 30 },
                  { header: "Type", key: "type", width: 15 },
                  { header: "UPN", key: "upn", width: 34 },
                  { header: "Mode", key: "mode", width: 34 },
                  { header: "État", key: "status", width: 22 },
                  { header: "Membres du groupe", key: "members", width: 60 },
                  { header: "Portée", key: "scope", width: 12 },
                  { header: "Fin", key: "end", width: 18 },
                ],
                rows: visible.map((a) => ({
                  role: a.roleName,
                  critical: isCriticalRole(a.roleDefinitionId) ? "Oui" : "Non",
                  principal: a.principal.displayName,
                  type: ROLE_PRINCIPAL_TYPE_LABELS[a.principal.type],
                  upn: a.principal.userPrincipalName ?? "",
                  mode: assignmentModeLabel(a),
                  status: assignmentStatusLabel(a),
                  members: (a.members ?? []).map((m) => m.userPrincipalName ?? m.displayName).join(", "),
                  scope: a.directoryScopeId,
                  end: formatDateTime(a.endDateTime),
                })),
              },
              {
                name: "Par compte",
                columns: [
                  { header: "Compte", key: "name", width: 30 },
                  { header: "UPN", key: "upn", width: 34 },
                  { header: "Type", key: "type", width: 14 },
                  { header: "Rôle critique", key: "critical", width: 13 },
                  { header: "Rôles", key: "roles", width: 80 },
                ],
                rows: accountSort.sorted.map((acc) => ({
                  name: acc.displayName,
                  upn: acc.userPrincipalName ?? "",
                  type: ROLE_PRINCIPAL_TYPE_LABELS[acc.type],
                  critical: acc.critical ? "Oui" : "Non",
                  roles: acc.roles
                    .map((r) => `${r.roleName} (${r.viaGroup ? `groupe ${r.viaGroup.displayName}` : "direct"}, ${r.status === "eligible" ? "éligible" : "actif"})`)
                    .join(" ; "),
                })),
              },
            ]}
          />
          <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 mr-1 ${isFetching ? "animate-spin" : ""}`} />Actualiser
          </Button>
        </div>
      </div>
      <p className="text-sm text-foreground/60 mb-4">
        Attributions de rôles Entra : <strong>directes</strong> (utilisateur ou application) ou via un{" "}
        <strong>groupe de rôle</strong> (groupe attribuable à un rôle, dont les membres héritent), actives ou éligibles (PIM).
        {data?.generatedAt ? ` Données lues ${timeAgo(data.generatedAt)}.` : ""}
      </p>

      {error && <Notice variant="error" className="mb-4">Erreur : {(error as Error).message}</Notice>}
      {data && !data.eligibleSupported && (
        <Notice className="mb-4">
          Attributions éligibles (PIM) non lisibles : licence Microsoft Entra ID P2 ou permission de lecture PIM manquante.
          Seules les attributions actives sont affichées.
        </Notice>
      )}
      {data && !canManage && (
        <Notice className="mb-4">
          Lecture seule : la modification des rôles exige le rôle Administrateur général ou Administrateur de rôle
          privilégié, et la permission <code>RoleManagement.ReadWrite.Directory</code> (<code>roles</code> dans{" "}
          <code>GRAPH_FEATURES</code>, consentement administrateur, puis reconnexion).
        </Notice>
      )}

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Input
          placeholder="Rôle, compte, UPN, membre de groupe..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-sm"
        />
        <div className="flex flex-wrap gap-2">
          <FilterChip id="all" current={filter} onSelect={setFilter} label="Tous" count={counts.all} />
          <FilterChip id="direct" current={filter} onSelect={setFilter} label="Directs" count={counts.direct} />
          <FilterChip id="group" current={filter} onSelect={setFilter} label="Groupes de rôle" count={counts.group} />
          <FilterChip id="eligible" current={filter} onSelect={setFilter} label="Éligibles" count={counts.eligible} />
          <FilterChip id="critical" current={filter} onSelect={setFilter} label="Critiques" count={counts.critical} />
        </div>
        <div className="flex gap-2 ml-auto">
          <FilterChip id="role" current={view} onSelect={setView} label="Par rôle" />
          <FilterChip id="account" current={view} onSelect={setView} label="Par compte" />
        </div>
      </div>

      <div className="rounded-md border bg-card">
        {view === "role" ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8"><span className="sr-only">Déplier</span></TableHead>
                <SortableHead label="Rôle" col="role" activeCol={roleSort.col} dir={roleSort.dir} onToggle={roleSort.toggle} />
                <SortableHead label="Directes" col="direct" activeCol={roleSort.col} dir={roleSort.dir} onToggle={roleSort.toggle} className="text-right" />
                <SortableHead label="Via groupe" col="group" activeCol={roleSort.col} dir={roleSort.dir} onToggle={roleSort.toggle} className="text-right" />
                <SortableHead label="Éligibles" col="eligible" activeCol={roleSort.col} dir={roleSort.dir} onToggle={roleSort.toggle} className="text-right" />
                <SortableHead label="Détenteurs" col="holders" activeCol={roleSort.col} dir={roleSort.dir} onToggle={roleSort.toggle} className="text-right" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <LoadingRow colSpan={6} label="Chargement des attributions de rôles…" />
              ) : (
                roleSort.sorted.map((r) => {
                  const open = expanded.has(r.roleDefinitionId);
                  return (
                    <Fragment key={r.roleDefinitionId}>
                      <TableRow className="cursor-pointer" onClick={() => toggle(r.roleDefinitionId)} aria-expanded={open}>
                        <TableCell>
                          {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{r.roleName}</span>
                            {r.critical && <span className={CRITICAL_BADGE}>Critique</span>}
                          </div>
                          {r.description && <div className="text-xs text-foreground/50 line-clamp-1">{r.description}</div>}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{r.direct}</TableCell>
                        <TableCell className="text-right tabular-nums">{r.viaGroup}</TableCell>
                        <TableCell className="text-right tabular-nums">{r.eligible}</TableCell>
                        <TableCell className="text-right tabular-nums">{r.holders}</TableCell>
                      </TableRow>
                      {open && (
                        <TableRow className="hover:bg-transparent">
                          <TableCell colSpan={6} className="bg-foreground/[0.02]">
                            {canManage && (
                              <div className="mb-2 flex justify-end">
                                <Button size="sm" variant="outline" onClick={() => setChange({ kind: "addDirect", roleDefinitionId: r.roleDefinitionId })}>
                                  <Plus className="h-3.5 w-3.5 mr-1" />Attribuer ce rôle
                                </Button>
                              </div>
                            )}
                            <RoleAssignmentList assignments={r.assignments} {...listProps} />
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })
              )}
              {!isLoading && roles.length === 0 && <EmptyRow colSpan={6}>Aucune attribution de rôle.</EmptyRow>}
            </TableBody>
          </Table>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <SortableHead label="Compte" col="name" activeCol={accountSort.col} dir={accountSort.dir} onToggle={accountSort.toggle} />
                <SortableHead label="Type" col="type" activeCol={accountSort.col} dir={accountSort.dir} onToggle={accountSort.toggle} />
                <SortableHead label="Rôles" col="roles" activeCol={accountSort.col} dir={accountSort.dir} onToggle={accountSort.toggle} />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <LoadingRow colSpan={3} label="Chargement des attributions de rôles…" />
              ) : (
                accountSort.sorted.map((acc) => (
                  <TableRow key={acc.id}>
                    <TableCell className="align-top">
                      <div className="font-medium">
                        {acc.displayName}
                        {acc.id === currentUserId && <span className="ml-1 text-[10px] font-medium text-primary">(vous)</span>}
                      </div>
                      <div className="text-xs text-foreground/50">{acc.userPrincipalName ?? ""}</div>
                      {acc.accountEnabled === false && <div className="text-[11px] text-red-600">Compte désactivé</div>}
                    </TableCell>
                    <TableCell className="align-top text-sm">{ROLE_PRINCIPAL_TYPE_LABELS[acc.type]}</TableCell>
                    <TableCell>
                      <ul className="space-y-1">
                        {acc.roles.map((r) => (
                          <li key={`${r.assignmentId}-${r.status}`} className="flex flex-wrap items-center gap-1.5 text-sm">
                            <span className="font-medium">{r.roleName}</span>
                            {r.critical && <span className={CRITICAL_BADGE}>Critique</span>}
                            <span className="text-xs text-foreground/60">
                              {r.viaGroup ? `Groupe de rôle : ${r.viaGroup.displayName}` : "Direct"} ·{" "}
                              {r.status === "eligible" ? "Éligible (PIM)" : "Active"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </TableCell>
                  </TableRow>
                ))
              )}
              {!isLoading && accounts.length === 0 && <EmptyRow colSpan={3}>Aucun compte.</EmptyRow>}
            </TableBody>
          </Table>
        )}
      </div>

      <RoleChangeDialog
        request={change}
        definitions={data?.definitions ?? []}
        assignments={all}
        currentUserId={currentUserId}
        onClose={() => setChange(null)}
      />
    </div>
  );
}
