"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Shield, Trash2, UserPlus, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ExportButton } from "@/components/ui/export-button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { groupsQuery, type GroupWithType } from "@/hooks/use-directory";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api";
import { getGroupTypeLabel, userGroupsQuery, type TabProps } from "./shared";

interface Props extends TabProps {
  /** Ouvre la copie des groupes vers un autre utilisateur. */
  onCopy: () => void;
}

export function GroupsTab({ user, active, open, onCopy }: Props) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [selectedGroup, setSelectedGroup] = useState<GroupWithType | null>(null);
  const [role, setRole] = useState<"member" | "owner">("member");
  const [addOpen, setAddOpen] = useState(false);

  // ── Groupes ──────────────────────────────────────────────────────
  const { data: userGroups, isLoading: groupsLoading } = useQuery({
    ...userGroupsQuery(user.id),
    enabled: open,
  });

  const { data: allGroups } = useQuery({
    ...groupsQuery,
    enabled: addOpen,
  });

  const userGroupIds = new Set(userGroups?.map((g) => g.id) ?? []);

  const availableGroups = allGroups
    ?.filter(
      (g) =>
        !userGroupIds.has(g.id) &&
        (g.displayName.toLowerCase().includes(search.toLowerCase()) ||
          (g.mail ?? "").toLowerCase().includes(search.toLowerCase()))
    )
    .slice(0, 8);

  const removeFromGroup = useMutation({
    mutationFn: (groupId: string) =>
      apiFetch(`/api/users/${user.id}/groups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupId, action: "remove", role: "member" }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user-groups", user.id] });
      queryClient.invalidateQueries({ queryKey: ["audit"] });
      toast({ title: "Retiré du groupe" });
    },
    onError: (err: Error) =>
      toast({ title: "Erreur", description: err.message, variant: "destructive" }),
  });

  const addToGroup = useMutation({
    mutationFn: () =>
      apiFetch(`/api/users/${user.id}/groups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupId: selectedGroup!.id, action: "add", role }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user-groups", user.id] });
      queryClient.invalidateQueries({ queryKey: ["audit"] });
      toast({ title: "Ajouté au groupe", description: `${user.displayName} → ${selectedGroup?.displayName}` });
      setSelectedGroup(null);
      setSearch("");
      setAddOpen(false);
    },
    onError: (err: Error) =>
      toast({ title: "Erreur", description: err.message, variant: "destructive" }),
  });

  if (!active) return null;

  return (
    <>
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-medium text-sm flex items-center gap-2">
            <Users className="h-4 w-4" />
            Groupes ({userGroups?.length ?? 0})
          </h3>
          <div className="flex items-center gap-2">
            <ExportButton
              fileBase={`groupes-${user.userPrincipalName}`}
              disabled={!userGroups || userGroups.length === 0}
              sheets={() => [{
                name: "Groupes",
                columns: [
                  { header: "Nom", key: "nom", width: 36 },
                  { header: "Type", key: "type", width: 14 },
                  { header: "Description", key: "desc", width: 44 },
                  { header: "Adresse mail", key: "mail", width: 30 },
                  { header: "ID", key: "id", width: 38 },
                ],
                rows: (userGroups ?? []).map((g) => ({
                  nom: g.displayName,
                  type: getGroupTypeLabel(g).label,
                  desc: g.description ?? "",
                  mail: g.mail ?? "",
                  id: g.id,
                })),
              }]}
            />
            <Button
              size="sm" variant="outline"
              onClick={onCopy}
              disabled={!userGroups || userGroups.length === 0}
              title="Copier les groupes de cet utilisateur vers un autre utilisateur"
            >
              <Copy className="h-3 w-3 mr-1" />
              Copier vers…
            </Button>
            <Button size="sm" variant="outline" onClick={() => setAddOpen(!addOpen)}>
              <UserPlus className="h-3 w-3 mr-1" />
              Ajouter
            </Button>
          </div>
        </div>

        {groupsLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
          </div>
        ) : userGroups?.length === 0 ? (
          <p className="text-sm text-foreground/40 text-center py-4">Aucun groupe</p>
        ) : (
          <div className="space-y-1">
            {userGroups?.map((group) => {
              const typeInfo = getGroupTypeLabel(group);
              return (
                <div key={group.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                  <div className="flex items-center gap-2 min-w-0">
                    <Badge variant={typeInfo.variant} className="text-xs shrink-0">{typeInfo.label}</Badge>
                    <span className="truncate font-medium">{group.displayName}</span>
                  </div>
                  <Button
                    size="sm" variant="ghost"
                    className="text-red-500 hover:text-red-700 dark:text-red-300 shrink-0 h-7 w-7 p-0"
                    onClick={() => removeFromGroup.mutate(group.id)}
                    disabled={removeFromGroup.isPending}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {addOpen && (
        <>
          <Separator />
          <div>
            <h3 className="font-medium text-sm flex items-center gap-2 mb-3">
              <Shield className="h-4 w-4" />
              Ajouter à un groupe
            </h3>
            <div className="space-y-3">
              <Input
                placeholder="Rechercher un groupe..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setSelectedGroup(null); }}
              />
              {search && (
                <div className="max-h-48 overflow-y-auto border rounded-md divide-y">
                  {availableGroups?.length === 0 ? (
                    <p className="text-sm text-foreground/40 text-center py-3">Aucun groupe disponible</p>
                  ) : (
                    availableGroups?.map((g) => (
                      <div
                        key={g.id}
                        className={`px-3 py-2 cursor-pointer text-sm transition-colors ${
                          selectedGroup?.id === g.id ? "bg-primary/10 text-primary" : "hover:bg-foreground/5"
                        }`}
                        onClick={() => setSelectedGroup(g)}
                      >
                        <div className="font-medium">{g.displayName}</div>
                        {g.mail && <div className="text-foreground/40 text-xs">{g.mail}</div>}
                      </div>
                    ))
                  )}
                </div>
              )}
              <Select value={role} onValueChange={(v) => setRole(v as "member" | "owner")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="member">Membre</SelectItem>
                  <SelectItem value="owner">Owner (propriétaire)</SelectItem>
                </SelectContent>
              </Select>
              <div className="flex gap-2">
                <Button className="flex-1" onClick={() => addToGroup.mutate()} disabled={!selectedGroup || addToGroup.isPending}>
                  {addToGroup.isPending ? "Ajout..." : "Ajouter au groupe"}
                </Button>
                <Button variant="outline" onClick={() => { setAddOpen(false); setSearch(""); setSelectedGroup(null); }}>
                  Annuler
                </Button>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
