"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { useToast } from "@/hooks/use-toast";
import { usersQuery } from "@/hooks/use-directory";
import { rolesQuery } from "@/hooks/use-roles";
import { apiFetch } from "@/lib/api";
import { errorMessage } from "@/lib/api-error";
import {
  checkGlobalAdminRemoval, isCriticalRole, roleErrorMessage,
  type RoleAssignmentRow, type RoleDefinitionInfo, type RoleGroupMember,
} from "@/lib/role-management";
import { PickList } from "./pick-list";

/** Modification demandée depuis l'écran Rôles. */
export type RoleChangeRequest =
  | { kind: "addDirect"; roleDefinitionId?: string }
  | { kind: "removeDirect"; assignment: RoleAssignmentRow }
  | { kind: "addMember"; group: RoleAssignmentRow }
  | { kind: "removeMember"; group: RoleAssignmentRow; member: RoleGroupMember };

interface Props {
  request: RoleChangeRequest | null;
  definitions: RoleDefinitionInfo[];
  assignments: RoleAssignmentRow[];
  currentUserId: string | null;
  onClose: () => void;
}

const TITLES: Record<RoleChangeRequest["kind"], string> = {
  addDirect: "Ajouter une attribution directe",
  removeDirect: "Retirer une attribution directe",
  addMember: "Ajouter un membre au groupe de rôle",
  removeMember: "Retirer un membre du groupe de rôle",
};

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/** Rôles portés (actifs ou éligibles) par un groupe, d'après les attributions chargées. */
function groupRoles(assignments: RoleAssignmentRow[], groupId: string): RoleAssignmentRow[] {
  return assignments.filter((a) => a.principal.id === groupId);
}

/**
 * Confirmation d'une modification de rôle (attribution directe ou membre d'un groupe de rôle),
 * avec avertissement renforcé pour les rôles critiques et son propre compte, puis toast
 * « Annuler » (rollback journalisé via l'historique d'audit).
 */
export function RoleChangeDialog({ request, definitions, assignments, currentUserId, onClose }: Props) {
  const [roleId, setRoleId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const needsUser = request?.kind === "addDirect" || request?.kind === "addMember";
  const { data: users } = useQuery({ ...usersQuery, enabled: needsUser });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: rolesQuery.queryKey });
    queryClient.invalidateQueries({ queryKey: ["audit"] });
  };

  function close() {
    setRoleId(null);
    setUserId(null);
    setConfirming(false);
    onClose();
  }

  // ── Cible de l'opération ──
  const selectedRoleId = request?.kind === "addDirect" ? (roleId ?? request.roleDefinitionId ?? null) : null;
  const selectedRole = definitions.find((d) => d.id === selectedRoleId) ?? null;
  const selectedUser = (users ?? []).find((u) => u.id === userId) ?? null;

  let roleIds: string[] = [];
  let targetUserId: string | null = null;
  let targetName = "";
  let roleLabel = "";
  if (request?.kind === "addDirect") {
    roleIds = selectedRoleId ? [selectedRoleId] : [];
    targetUserId = userId;
    targetName = selectedUser?.displayName ?? "";
    roleLabel = selectedRole?.displayName ?? "";
  } else if (request?.kind === "removeDirect") {
    roleIds = [request.assignment.roleDefinitionId];
    targetUserId = request.assignment.principal.id;
    targetName = request.assignment.principal.displayName;
    roleLabel = request.assignment.roleName;
  } else if (request) {
    const carried = groupRoles(assignments, request.group.principal.id);
    roleIds = carried.map((a) => a.roleDefinitionId);
    roleLabel = [...new Set(carried.map((a) => a.roleName))].join(", ");
    if (request.kind === "addMember") {
      targetUserId = userId;
      targetName = selectedUser?.displayName ?? "";
    } else {
      targetUserId = request.member.id;
      targetName = request.member.displayName;
    }
  }
  const critical = roleIds.some(isCriticalRole);
  const self = targetUserId != null && targetUserId === currentUserId;
  const isRemoval = request?.kind === "removeDirect" || request?.kind === "removeMember";

  // Contrôle anticipé (le serveur le refait sur données fraîches)
  const lastGlobalAdmin =
    request?.kind === "removeDirect"
      ? checkGlobalAdminRemoval(assignments, { kind: "removeAssignment", assignmentId: request.assignment.id })
      : request?.kind === "removeMember"
        ? checkGlobalAdminRemoval(assignments, { kind: "removeMember", groupId: request.group.principal.id, userId: request.member.id })
        : null;

  const alreadyMember =
    request?.kind === "addMember" && userId != null && (request.group.members ?? []).some((m) => m.id === userId);
  const alreadyDirect =
    request?.kind === "addDirect" &&
    assignments.some(
      (a) => a.status === "active" && a.principal.id === userId && a.roleDefinitionId === selectedRoleId && a.directoryScopeId === "/"
    );

  const ready =
    request?.kind === "addDirect" ? !!selectedRoleId && !!userId && !alreadyDirect
      : request?.kind === "addMember" ? !!userId && !alreadyMember
        : true;
  const showConfirm = confirming || isRemoval;

  async function apply() {
    if (!request) return;
    setLoading(true);
    try {
      let res: { auditId?: string };
      let title: string;
      let description: string;
      if (request.kind === "addDirect") {
        res = await apiFetch(`/api/roles/assignments`, json({ principalId: userId, roleDefinitionId: selectedRoleId }));
        title = "Rôle attribué";
        description = `« ${roleLabel} » attribué directement à ${targetName}.`;
      } else if (request.kind === "removeDirect") {
        res = await apiFetch(`/api/roles/assignments/${encodeURIComponent(request.assignment.id)}`, { method: "DELETE" });
        title = "Attribution retirée";
        description = `« ${roleLabel} » retiré de ${targetName}.`;
      } else {
        const add = request.kind === "addMember";
        res = await apiFetch(
          `/api/roles/groups/${encodeURIComponent(request.group.principal.id)}/members`,
          json({ userId: targetUserId, action: add ? "add" : "remove" })
        );
        title = add ? "Membre ajouté" : "Membre retiré";
        description = `${targetName} ${add ? "ajouté au" : "retiré du"} groupe « ${request.group.principal.displayName} ».`;
      }
      refresh();
      const auditId = res.auditId;
      toast({
        title,
        description,
        ...(auditId
          ? {
              action: {
                label: "Annuler",
                onClick: () => {
                  apiFetch<{ summary?: string }>(`/api/audit/${encodeURIComponent(auditId)}/rollback`, { method: "POST" })
                    .then((r) => toast({ title: "Modification annulée", description: r.summary }))
                    .catch((e) => toast({ title: "Annulation impossible", description: roleErrorMessage(errorMessage(e)), variant: "destructive" }))
                    .finally(refresh);
                },
              },
            }
          : {}),
      });
      close();
    } catch (e) {
      toast({ title: "Erreur", description: roleErrorMessage(errorMessage(e)), variant: "destructive" });
      setConfirming(false);
      refresh();
    } finally {
      setLoading(false);
    }
  }

  const userItems = (users ?? [])
    .filter((u) => u.accountEnabled !== false)
    .map((u) => ({ id: u.id, label: u.displayName, detail: u.userPrincipalName, badge: u.id === currentUserId ? "vous" : null }));
  const roleItems = definitions.map((d) => ({
    id: d.id,
    label: d.displayName,
    detail: d.description,
    badge: isCriticalRole(d.id) ? "critique" : null,
  }));

  return (
    <Dialog open={request != null} onOpenChange={(o) => !o && !loading && close()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{request ? TITLES[request.kind] : ""}</DialogTitle>
        </DialogHeader>

        {request && !showConfirm && (
          <div className="space-y-4 min-w-0 text-sm">
            {request.kind === "addDirect" && (
              <div className="space-y-1">
                <span className="text-xs font-medium">Rôle</span>
                <PickList
                  items={roleItems}
                  selectedId={selectedRoleId}
                  onSelect={setRoleId}
                  placeholder="Rechercher un rôle..."
                  empty="Aucun rôle."
                />
              </div>
            )}
            {request.kind === "addMember" && (
              <p className="text-foreground/60">
                Groupe : <span className="font-medium text-foreground">{request.group.principal.displayName}</span>
                {roleLabel && <> — rôle(s) hérité(s) : <span className="font-medium text-foreground">{roleLabel}</span></>}
              </p>
            )}
            <div className="space-y-1">
              <span className="text-xs font-medium">Utilisateur</span>
              <PickList
                items={userItems}
                selectedId={userId}
                onSelect={setUserId}
                placeholder="Rechercher un utilisateur..."
                empty={users ? "Aucun utilisateur." : "Chargement…"}
              />
            </div>
            {alreadyMember && <Notice compact>Ce compte est déjà membre du groupe.</Notice>}
            {alreadyDirect && <Notice compact>Ce compte détient déjà ce rôle par une attribution directe active.</Notice>}
          </div>
        )}

        {request && showConfirm && (
          <div className="space-y-3 text-sm">
            <p>
              {request.kind === "addDirect" && <>Attribuer directement le rôle <strong>« {roleLabel} »</strong> à <strong>{targetName}</strong> (attribution active, permanente, à l&apos;échelle du tenant) ?</>}
              {request.kind === "removeDirect" && <>Retirer l&apos;attribution directe du rôle <strong>« {roleLabel} »</strong> de <strong>{targetName}</strong> ?</>}
              {request.kind === "addMember" && <>Ajouter <strong>{targetName}</strong> au groupe de rôle <strong>« {request.group.principal.displayName} »</strong> ? Il héritera de : <strong>{roleLabel}</strong>.</>}
              {request.kind === "removeMember" && <>Retirer <strong>{targetName}</strong> du groupe de rôle <strong>« {request.group.principal.displayName} »</strong> ? Il perdra : <strong>{roleLabel}</strong> (sauf autre attribution).</>}
            </p>
            {critical && (
              <Notice compact variant="error">
                <span className="inline-flex items-start gap-1.5">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Rôle critique : il permet de prendre le contrôle du tenant.{" "}
                    {isRemoval ? "Vérifiez qu'un autre administrateur conserve ce rôle." : "Ne l'attribuez qu'à un compte dédié, protégé par MFA."}
                  </span>
                </span>
              </Notice>
            )}
            {self && (
              <Notice compact variant="error">
                Vous modifiez <strong>votre propre compte</strong>.{" "}
                {isRemoval ? "Vous pourriez perdre l'accès à cet écran et ne plus pouvoir annuler." : "Préférez une attribution par un autre administrateur."}
              </Notice>
            )}
            {lastGlobalAdmin && <Notice compact variant="error">{lastGlobalAdmin}</Notice>}
            <p className="text-xs text-foreground/60">
              Opération journalisée, annulable depuis le toast ou l&apos;historique d&apos;audit. Exige la permission{" "}
              <code>RoleManagement.ReadWrite.Directory</code> (<code>roles</code> dans <code>GRAPH_FEATURES</code>).
            </p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={confirming && !isRemoval ? () => setConfirming(false) : close} disabled={loading}>
            {confirming && !isRemoval ? "Retour" : "Annuler"}
          </Button>
          {showConfirm ? (
            <Button variant={isRemoval || critical ? "destructive" : "default"} onClick={apply} disabled={loading || !!lastGlobalAdmin}>
              {loading ? "En cours..." : isRemoval ? "Confirmer le retrait" : "Confirmer l'ajout"}
            </Button>
          ) : (
            <Button onClick={() => setConfirming(true)} disabled={!ready}>Continuer</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
