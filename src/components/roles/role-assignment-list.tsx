"use client";

import { Minus, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import {
  ROLE_PRINCIPAL_TYPE_LABELS, assignmentStatusLabel, isGroupAssignment, isRemovableDirect,
  type RoleAssignmentRow, type RoleGroupMember,
} from "@/lib/role-management";

interface Props {
  assignments: RoleAssignmentRow[];
  canManage: boolean;
  currentUserId: string | null;
  onRemoveDirect: (a: RoleAssignmentRow) => void;
  onAddMember: (group: RoleAssignmentRow) => void;
  onRemoveMember: (group: RoleAssignmentRow, member: RoleGroupMember) => void;
}

const pill = "inline-block rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap";
const MODE_DIRECT = `${pill} bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300`;
const MODE_GROUP = `${pill} bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300`;
const STATUS_ACTIVE = `${pill} bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300`;
const STATUS_ELIGIBLE = `${pill} bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300`;

export function AssignmentBadges({ a }: { a: RoleAssignmentRow }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className={isGroupAssignment(a) ? MODE_GROUP : MODE_DIRECT}>
        {isGroupAssignment(a) ? `Groupe de rôle : ${a.principal.displayName}` : "Direct"}
      </span>
      <span className={a.status === "eligible" ? STATUS_ELIGIBLE : STATUS_ACTIVE}>{assignmentStatusLabel(a)}</span>
    </span>
  );
}

const You = ({ show }: { show: boolean }) =>
  show ? <span className="ml-1 text-[10px] font-medium text-primary">(vous)</span> : null;

/** Détail des attributions d'un rôle : mode, état, membres des groupes de rôle, actions. */
export function RoleAssignmentList({ assignments, canManage, currentUserId, onRemoveDirect, onAddMember, onRemoveMember }: Props) {
  return (
    <ul className="divide-y rounded-md border bg-background">
      {assignments.map((a) => {
        const group = isGroupAssignment(a);
        const readOnlyPim = a.status === "eligible" || a.activatedViaPim;
        return (
          <li key={`${a.status}-${a.id}`} className="p-3 text-sm space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-medium">
                  {a.principal.displayName}
                  <You show={a.principal.id === currentUserId} />
                  {a.principal.accountEnabled === false && (
                    <span className="ml-2 text-[11px] text-red-600">compte désactivé</span>
                  )}
                </div>
                <div className="text-xs text-foreground/50">
                  {ROLE_PRINCIPAL_TYPE_LABELS[a.principal.type]}
                  {a.principal.userPrincipalName ? ` — ${a.principal.userPrincipalName}` : ""}
                  {a.directoryScopeId !== "/" ? ` — portée : ${a.directoryScopeId}` : ""}
                  {a.endDateTime ? ` — jusqu'au ${formatDateTime(a.endDateTime)}` : ""}
                </div>
                <div className="mt-1"><AssignmentBadges a={a} /></div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {readOnlyPim && <span className="text-xs text-foreground/50 italic">Lecture seule — gérer dans PIM</span>}
                {canManage && isRemovableDirect(a) && (
                  <Button size="sm" variant="ghost" className="text-red-600" onClick={() => onRemoveDirect(a)}>
                    <Minus className="h-3.5 w-3.5 mr-1" />Retirer
                  </Button>
                )}
                {canManage && group && a.status === "active" && (
                  <Button size="sm" variant="ghost" onClick={() => onAddMember(a)}>
                    <UserPlus className="h-3.5 w-3.5 mr-1" />Ajouter un membre
                  </Button>
                )}
              </div>
            </div>
            {group && (
              <div className="ml-3 border-l pl-3">
                <div className="text-xs text-foreground/60 mb-1">
                  {a.members?.length ?? 0} membre(s) héritant du rôle
                  {a.principal.isAssignableToRole === false && " — groupe non attribuable à un rôle"}
                </div>
                {(a.members ?? []).length > 0 && (
                  <ul className="space-y-0.5">
                    {(a.members ?? []).map((m) => (
                      <li key={m.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="min-w-0 truncate">
                          {m.displayName}
                          <You show={m.id === currentUserId} />
                          <span className="text-foreground/50">{m.userPrincipalName ? ` — ${m.userPrincipalName}` : ""}</span>
                          {m.accountEnabled === false && <span className="ml-1 text-red-600">(désactivé)</span>}
                        </span>
                        {canManage && a.status === "active" && (
                          <Button size="sm" variant="ghost" className="h-6 text-red-600" onClick={() => onRemoveMember(a, m)}>
                            Retirer un membre
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </li>
        );
      })}
      {assignments.length === 0 && (
        <li className="p-3 text-sm text-foreground/50">Aucune attribution pour ce filtre.</li>
      )}
    </ul>
  );
}
