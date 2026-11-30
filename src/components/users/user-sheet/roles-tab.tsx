"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Crown, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api";
import type { DirectoryRole } from "@/services/graph/roles";
import { PermissionWarning, type TabProps } from "./shared";

export function RolesTab({ user, open, active }: TabProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // ── Rôles AD ─────────────────────────────────────────────────────
  const { data: allRoles, isLoading: allRolesLoading } = useQuery<DirectoryRole[]>({
    queryKey: ["directory-roles"],
    queryFn: () => apiFetch<DirectoryRole[]>("/api/roles"),
    enabled: open && active,
    staleTime: 5 * 60 * 1000,
  });

  const {
    data: userRoles,
    isLoading: userRolesLoading,
    error: rolesError,
  } = useQuery<DirectoryRole[]>({
    queryKey: ["user-roles", user.id],
    queryFn: () => apiFetch<DirectoryRole[]>(`/api/users/${user.id}/roles`),
    enabled: open && active,
    retry: false,
  });

  const [roleSearch, setRoleSearch] = useState("");
  const [confirmRoleRemove, setConfirmRoleRemove] = useState<string | null>(null);

  const userRoleIds = new Set(userRoles?.map((r) => r.id) ?? []);

  const roleMutation = useMutation({
    mutationFn: ({ roleId, roleName, action }: { roleId: string; roleName: string; action: "assign" | "remove" }) =>
      apiFetch(`/api/users/${user.id}/roles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roleId, roleName, action }),
      }),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["user-roles", user.id] });
      queryClient.invalidateQueries({ queryKey: ["audit"] });
      toast({ title: vars.action === "assign" ? "Rôle attribué" : "Rôle retiré" });
      setConfirmRoleRemove(null);
    },
    onError: (err: Error) =>
      toast({ title: "Erreur", description: err.message, variant: "destructive" }),
  });

  if (!active) return null;

  return (
    <div>
      <h3 className="font-medium text-sm flex items-center gap-2 mb-4">
        <Crown className="h-4 w-4" />
        Rôles Azure AD
      </h3>
      {rolesError && (
        <PermissionWarning message="La permission Directory.ReadWrite.All est requise pour gérer les rôles." />
      )}

      {/* Rôles actuels */}
      {userRolesLoading ? (
        <div className="space-y-2 mb-4">{Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
      ) : !rolesError && (
        <div className="mb-5">
          <p className="text-xs font-medium text-foreground/50 uppercase tracking-wide mb-2">
            Rôles attribués ({userRoles?.length ?? 0})
          </p>
          {userRoles?.length === 0 ? (
            <p className="text-sm text-foreground/40 py-2">Aucun rôle AD attribué</p>
          ) : (
            <div className="space-y-1">
              {userRoles?.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-md border px-3 py-2 bg-primary/5 border-primary/20">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{r.displayName}</p>
                    {r.description && <p className="text-xs text-foreground/40 truncate">{r.description}</p>}
                  </div>
                  {confirmRoleRemove === r.id ? (
                    <div className="flex items-center gap-1 ml-2 shrink-0">
                      <span className="text-xs text-foreground/60">Retirer ?</span>
                      <Button size="sm" variant="destructive" className="text-xs h-6 px-2"
                        onClick={() => roleMutation.mutate({ roleId: r.id, roleName: r.displayName, action: "remove" })}
                        disabled={roleMutation.isPending}>Oui</Button>
                      <Button size="sm" variant="ghost" className="text-xs h-6 px-2" onClick={() => setConfirmRoleRemove(null)}>Non</Button>
                    </div>
                  ) : (
                    <Button size="sm" variant="ghost"
                      className="text-red-500 hover:text-red-700 dark:text-red-300 shrink-0 h-7 w-7 p-0 ml-2"
                      onClick={() => setConfirmRoleRemove(r.id)} disabled={roleMutation.isPending}>
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Attribuer un rôle */}
      {!rolesError && (
        <>
          <Separator className="mb-4" />
          <p className="text-xs font-medium text-foreground/50 uppercase tracking-wide mb-2">Attribuer un rôle</p>
          <Input placeholder="Rechercher un rôle..." value={roleSearch} onChange={(e) => setRoleSearch(e.target.value)} className="mb-2" />
          {allRolesLoading ? (
            <div className="space-y-1">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-9 w-full" />)}</div>
          ) : (
            <div className="max-h-48 overflow-y-auto border rounded-md divide-y">
              {allRoles
                ?.filter((r) => !userRoleIds.has(r.id) && (roleSearch === "" || r.displayName.toLowerCase().includes(roleSearch.toLowerCase())))
                .map((r) => (
                  <div key={r.id} className="flex items-center justify-between px-3 py-2 hover:bg-foreground/5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{r.displayName}</p>
                      {r.description && <p className="text-xs text-foreground/40 truncate">{r.description}</p>}
                    </div>
                    <Button size="sm" variant="outline" className="ml-2 text-xs h-7 shrink-0"
                      onClick={() => roleMutation.mutate({ roleId: r.id, roleName: r.displayName, action: "assign" })}
                      disabled={roleMutation.isPending}>
                      Attribuer
                    </Button>
                  </div>
                ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
