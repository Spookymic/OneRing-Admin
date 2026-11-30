"use client";

import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Table, TableBody, TableCell, TableHeader, TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Ban, Plus, ShieldAlert, ShieldCheck } from "lucide-react";
import { CreateSharedMailboxDialog } from "@/components/mailboxes/create-shared-mailbox-dialog";
import { MailboxDelegationsSheet } from "@/components/mailboxes/mailbox-delegations-sheet";
import { MailboxSigninDialog, type SigninChange } from "@/components/mailboxes/mailbox-signin-dialog";
import { useAdminSettings } from "@/lib/admin-settings";
import { apiFetch } from "@/lib/api";
import { useSort } from "@/lib/use-sort";
import { usersQuery } from "@/hooks/use-directory";
import { SortableHead } from "@/components/ui/sortable-head";
import { ExportButton } from "@/components/ui/export-button";
import { FilterChip } from "@/components/ui/filter-chip";
import type { SharedMailbox } from "@/services/exchange/shared-mailboxes";
import { Notice } from "@/components/ui/notice";
import { EmptyRow, LoadingRow } from "@/components/ui/table-state-rows";

type MbxSortCol = "displayName" | "mail" | "signin";
type SigninState = "enabled" | "blocked" | "unknown";
type SigninFilter = "all" | "enabled" | "blocked";

const SIGNIN_LABELS: Record<SigninState, string> = {
  enabled: "Connexion autorisée",
  blocked: "Connexion bloquée",
  unknown: "Inconnu",
};

const SIGNIN_BADGE: Record<SigninState, string> = {
  enabled: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  blocked: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  unknown: "bg-foreground/5 text-foreground/50",
};

export default function MailboxesPage() {
  const [search, setSearch] = useState("");
  const [signinFilter, setSigninFilter] = useState<SigninFilter>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<SharedMailbox | null>(null);
  const [signinChange, setSigninChange] = useState<SigninChange | null>(null);
  const { settings } = useAdminSettings();

  const { data: mailboxes, isLoading, error } = useQuery<SharedMailbox[]>({
    queryKey: ["shared-mailboxes"],
    queryFn: () => apiFetch<SharedMailbox[]>("/api/mailboxes"),
  });

  // État du compte de chaque boîte : l'identifiant de la boîte est celui de son compte Entra.
  const { data: users, isLoading: usersLoading } = useQuery(usersQuery);
  const enabledById = useMemo(
    () => new Map((users ?? []).map((u) => [u.id, u.accountEnabled])),
    [users]
  );
  const signinOf = (m: SharedMailbox): SigninState => {
    const enabled = enabledById.get(m.id);
    return enabled == null ? "unknown" : enabled ? "enabled" : "blocked";
  };

  const q = search.toLowerCase();
  const searched = (mailboxes ?? []).filter(
    (m) => m.displayName.toLowerCase().includes(q) || (m.mail ?? "").toLowerCase().includes(q)
  );
  const filtered = searched.filter((m) => signinFilter === "all" || signinOf(m) === signinFilter);
  const enabledMailboxes = (mailboxes ?? []).filter((m) => signinOf(m) === "enabled");
  const blockedCount = (mailboxes ?? []).filter((m) => signinOf(m) === "blocked").length;

  const { sorted, col, dir, toggle } = useSort<SharedMailbox, MbxSortCol>(
    filtered,
    (m, c) => (c === "mail" ? m.mail ?? "" : c === "signin" ? SIGNIN_LABELS[signinOf(m)] : m.displayName)
  );

  const askSignin = (targets: SharedMailbox[], enable: boolean) =>
    setSigninChange({ mailboxes: targets.map(({ id, displayName, mail }) => ({ id, displayName, mail })), enable });

  if (error) {
    return (
      <div>
        <h2 className="text-2xl font-bold mb-4">Boîtes partagées</h2>
        <Notice variant="error">
          Erreur : {(error as Error).message}
        </Notice>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold">Boîtes partagées</h2>
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{filtered.length} / {mailboxes?.length ?? 0}</Badge>
          <ExportButton
            fileBase="onering-boites-partagees"
            disabled={!mailboxes}
            sheets={() => [{
              name: "Boîtes partagées",
              columns: [
                { header: "Nom", key: "nom", width: 34 },
                { header: "Email", key: "mail", width: 40 },
                { header: "Connexion du compte", key: "signin", width: 22 },
              ],
              rows: sorted.map((m) => ({ nom: m.displayName, mail: m.mail ?? "", signin: SIGNIN_LABELS[signinOf(m)] })),
            }]}
          />
          <Link
            href="/dashboard/orphan-delegations"
            className="inline-flex items-center gap-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors"
            title="Détecter les délégations détenues par des comptes supprimés"
          >
            <ShieldAlert className="h-4 w-4" />
            Délégations orphelines
          </Link>
          {!settings.hideGroupCreation && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4 mr-1" />Nouvelle boîte partagée
            </Button>
          )}
        </div>
      </div>

      {enabledMailboxes.length > 0 && (
        <Notice className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <span>
            <strong>{enabledMailboxes.length}</strong> boîte(s) partagée(s) autorisent encore la connexion directe à
            leur compte. Ce n&apos;est pas nécessaire pour les utiliser : bloquer la connexion supprime une porte
            d&apos;entrée sans couper la boîte aux lettres.
          </span>
          <Button size="sm" variant="destructive" onClick={() => askSignin(enabledMailboxes, false)}>
            <Ban className="h-4 w-4 mr-1" />Tout bloquer ({enabledMailboxes.length})
          </Button>
        </Notice>
      )}

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Input
          placeholder="Rechercher une boîte..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-sm"
        />
        <div className="flex flex-wrap gap-2">
          <FilterChip id="all" current={signinFilter} onSelect={setSigninFilter} label="Toutes" count={mailboxes?.length} />
          <FilterChip id="enabled" current={signinFilter} onSelect={setSigninFilter} label="Connexion autorisée" count={enabledMailboxes.length} />
          <FilterChip id="blocked" current={signinFilter} onSelect={setSigninFilter} label="Connexion bloquée" count={blockedCount} />
        </div>
      </div>
      <div className="rounded-md border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <SortableHead label="Nom"       col="displayName" activeCol={col} dir={dir} onToggle={toggle} />
              <SortableHead label="Email"     col="mail"        activeCol={col} dir={dir} onToggle={toggle} />
              <SortableHead label="Connexion" col="signin"      activeCol={col} dir={dir} onToggle={toggle} />
              <th className="p-3"><span className="sr-only">Actions</span></th>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading
              ? (
                  <LoadingRow colSpan={4} label="Chargement des boîtes partagées…" />
                )
              : sorted.map((m) => {
                  const state = signinOf(m);
                  return (
                    <TableRow
                      key={m.id}
                      className="cursor-pointer hover:bg-foreground/5"
                      onClick={() => setSelected(m)}
                    >
                      <TableCell className="font-medium">{m.displayName}</TableCell>
                      <TableCell className="text-gray-500 dark:text-gray-400">{m.mail ?? "-"}</TableCell>
                      <TableCell>
                        {usersLoading ? (
                          <span className="text-xs text-foreground/40">…</span>
                        ) : (
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${SIGNIN_BADGE[state]}`}
                            title={state === "unknown" ? "Compte introuvable dans l'annuaire" : undefined}
                          >
                            {SIGNIN_LABELS[state]}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        {state === "enabled" && (
                          <Button size="sm" variant="ghost" className="text-red-600" onClick={() => askSignin([m], false)}>
                            <Ban className="h-3.5 w-3.5 mr-1" />Bloquer
                          </Button>
                        )}
                        {state === "blocked" && (
                          <Button size="sm" variant="ghost" className="text-foreground/50" onClick={() => askSignin([m], true)}>
                            <ShieldCheck className="h-3.5 w-3.5 mr-1" />Autoriser
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
            {!isLoading && sorted.length === 0 && <EmptyRow colSpan={4}>Aucune boîte partagée.</EmptyRow>}
          </TableBody>
        </Table>
      </div>

      <CreateSharedMailboxDialog open={createOpen} onClose={() => setCreateOpen(false)} />
      <MailboxDelegationsSheet
        mailbox={selected}
        open={selected !== null}
        onClose={() => setSelected(null)}
      />
      <MailboxSigninDialog change={signinChange} onClose={() => setSigninChange(null)} />
    </div>
  );
}
