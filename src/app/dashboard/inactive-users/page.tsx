"use client";

import { usersQuery } from "@/hooks/use-directory";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHeader, TableRow,
} from "@/components/ui/table";
import { format, formatDistanceToNow } from "date-fns";
import { fr } from "date-fns/locale";
import { apiFetch } from "@/lib/api";
import { ExportButton } from "@/components/ui/export-button";
import type { M365User } from "@/services/graph/users";
import { UserGroupsSheet } from "@/components/users/user-groups-sheet";
import { Notice } from "@/components/ui/notice";
import { EmptyRow, LoadingRow } from "@/components/ui/table-state-rows";

interface InactiveUser {
  id: string;
  displayName: string;
  userPrincipalName: string;
  licenseCount: number;
  lastSignIn: string | null;
}

export default function InactiveUsersPage() {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<M365User | null>(null);

  const { data, isLoading, error } = useQuery<{ supported: boolean; days: number; users: InactiveUser[] }>({
    queryKey: ["inactive-users"],
    queryFn: () => apiFetch<{ supported: boolean; days: number; users: InactiveUser[] }>("/api/anomalies/inactive-users"),
    staleTime: 10 * 60 * 1000,
  });

  // Liste complète des utilisateurs pour ouvrir la fiche au clic
  const { data: allUsers } = useQuery({
    ...usersQuery,
  });

  const users = (data?.users ?? []).filter(
    (u) =>
      u.displayName.toLowerCase().includes(search.toLowerCase()) ||
      u.userPrincipalName.toLowerCase().includes(search.toLowerCase())
  );

  const totalLicenses = (data?.users ?? []).reduce((s, u) => s + u.licenseCount, 0);

  function openUser(id: string) {
    const full = allUsers?.find((u) => u.id === id);
    if (full) setSelected(full);
  }

  if (error) {
    return (
      <div>
        <h2 className="text-2xl font-bold mb-4">Utilisateurs inactifs</h2>
        <Notice variant="error">
          Erreur : {(error as Error).message}
        </Notice>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <div>
          <h2 className="text-2xl font-bold">Utilisateurs inactifs</h2>
          <p className="text-sm text-foreground/50 mt-0.5">
            Comptes actifs et licenciés sans connexion depuis &gt; {data?.days ?? 90} jours.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {totalLicenses > 0 && <Badge variant="secondary">≈ {totalLicenses} licence(s) récupérable(s)</Badge>}
          <ExportButton
            fileBase="onering-utilisateurs-inactifs"
            disabled={data?.supported === false}
            sheets={() => [{
              name: "Utilisateurs inactifs",
              columns: [
                { header: "Nom", key: "nom", width: 28 },
                { header: "UPN", key: "upn", width: 34 },
                { header: "Nb licences", key: "licences", width: 12 },
                { header: "Dernier accès", key: "acces", width: 16 },
              ],
              rows: users.map((u) => ({
                nom: u.displayName,
                upn: u.userPrincipalName,
                licences: u.licenseCount,
                acces: u.lastSignIn ? format(new Date(u.lastSignIn), "dd/MM/yyyy") : "jamais connecté",
              })),
            }]}
          />
        </div>
      </div>

      {data?.supported === false ? (
        <Notice>
          Données de connexion indisponibles — une licence Microsoft Entra Premium (P1/P2) est requise pour <code>signInActivity</code>.
        </Notice>
      ) : (
        <>
          <div className="flex gap-3 mb-4">
            <Input
              placeholder="Rechercher un utilisateur..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-sm"
            />
          </div>
          <div className="rounded-md border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <th className="p-3 text-sm font-medium text-left">Nom</th>
                  <th className="p-3 text-sm font-medium text-left">UPN</th>
                  <th className="p-3 text-sm font-medium text-left">Licences</th>
                  <th className="p-3 text-sm font-medium text-left">Dernier accès</th>
                  <th className="p-3 text-sm font-medium text-left">Ancienneté</th>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading
                  ? (
                      <LoadingRow colSpan={5} label="Chargement des utilisateurs inactifs…" />
                    )
                  : users.map((u) => {
                      const created = allUsers?.find((x) => x.id === u.id)?.createdDateTime;
                      return (
                        <TableRow
                          key={u.id}
                          className="cursor-pointer hover:bg-foreground/5"
                          onClick={() => openUser(u.id)}
                        >
                          <TableCell className="font-medium">{u.displayName}</TableCell>
                          <TableCell className="text-sm text-gray-500 dark:text-gray-400">{u.userPrincipalName}</TableCell>
                          <TableCell className="text-sm">{u.licenseCount}</TableCell>
                          <TableCell className="text-sm text-gray-500 dark:text-gray-400">
                            {u.lastSignIn
                              ? format(new Date(u.lastSignIn), "dd MMM yyyy", { locale: fr })
                              : "jamais connecté"}
                          </TableCell>
                          <TableCell className="text-sm text-gray-500 dark:text-gray-400">
                            {created ? `il y a ${formatDistanceToNow(new Date(created), { locale: fr })}` : "—"}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                {!isLoading && users.length === 0 && (
                  <EmptyRow colSpan={5}>Aucun utilisateur inactif.</EmptyRow>
                )}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      {selected && (
        <UserGroupsSheet
          user={selected}
          open={!!selected}
          onClose={() => setSelected(null)}
          initialTab="licenses"
        />
      )}
    </div>
  );
}
