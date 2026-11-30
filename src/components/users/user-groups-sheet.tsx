"use client";

import { useState } from "react";
import { Sheet, SheetContent, SheetHeader } from "@/components/ui/sheet";
import type { M365User } from "@/services/graph/users";
import { CopyAccessDialog, type CopyScope } from "@/components/users/copy-access-dialog";
import { AccountActions, useAccountEnabled } from "@/components/users/user-sheet/account-actions";
import { UserSummary } from "@/components/users/user-sheet/user-summary";
import { TabNav } from "@/components/users/user-sheet/tab-nav";
import { GroupsTab } from "@/components/users/user-sheet/groups-tab";
import { MailboxesTab } from "@/components/users/user-sheet/mailboxes-tab";
import { LicensesTab } from "@/components/users/user-sheet/licenses-tab";
import { SignInsTab } from "@/components/users/user-sheet/signins-tab";
import { RolesTab } from "@/components/users/user-sheet/roles-tab";
import { AbsenceTab } from "@/components/users/user-sheet/absence-tab";
import type { Tab } from "@/components/users/user-sheet/shared";

interface Props {
  user: M365User;
  open: boolean;
  onClose: () => void;
  onResetPassword?: () => void;
  initialTab?: Tab;
}

/**
 * Fiche latérale d'un utilisateur : en-tête (identité, actions du compte) et onglets.
 * Chaque onglet porte ses requêtes, mutations et états ; il reste monté (état conservé au
 * changement d'onglet) et n'affiche son contenu / ne lance ses requêtes que lorsqu'il est actif.
 */
export function UserGroupsSheet({ user, open, onClose, onResetPassword, initialTab }: Props) {
  // Copie vers un autre utilisateur : groupes (onglet Groupes) ou boîtes partagées (onglet du même nom)
  const [copyScope, setCopyScope] = useState<CopyScope | null>(null);
  const [tab, setTab] = useState<Tab>(initialTab ?? "groups");

  // Retour à l'onglet initial à l'ouverture (ou si l'onglet demandé change), ajusté pendant le rendu
  const [syncedTab, setSyncedTab] = useState({ open, initialTab });
  if (syncedTab.open !== open || syncedTab.initialTab !== initialTab) {
    setSyncedTab({ open, initialTab });
    if (open) setTab(initialTab ?? "groups");
  }

  const account = useAccountEnabled(user);

  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent side="right" className="w-full data-[side=right]:sm:max-w-2xl overflow-y-auto p-0">
        <SheetHeader className="p-6 pb-4 border-b">
          <UserSummary user={user} open={open} currentEnabled={account.currentEnabled} />
          <AccountActions user={user} account={account} onResetPassword={onResetPassword} />
          {copyScope && (
            <CopyAccessDialog user={user} open scope={copyScope} onClose={() => setCopyScope(null)} />
          )}

          {/* Onglets */}
          <TabNav user={user} open={open} tab={tab} onTabChange={setTab} />
        </SheetHeader>

        <div className="p-6 space-y-6">
          <GroupsTab user={user} open={open} active={tab === "groups"} onCopy={() => setCopyScope("groups")} />
          <MailboxesTab user={user} open={open} active={tab === "mailboxes"} onCopy={() => setCopyScope("mailboxes")} />
          <LicensesTab user={user} open={open} active={tab === "licenses"} />
          <SignInsTab user={user} open={open} active={tab === "signins"} />
          <RolesTab user={user} open={open} active={tab === "roles"} />
          <AbsenceTab user={user} open={open} active={tab === "absence"} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
