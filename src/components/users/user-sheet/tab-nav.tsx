"use client";

import { useQuery } from "@tanstack/react-query";
import { BellOff, Crown, Inbox, Shield, Users, Wifi } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAdminSettings } from "@/lib/admin-settings";
import type { UserSharedMailboxesResponse } from "@/lib/mailbox-access";
import type { M365User } from "@/services/graph/users";
import { userGroupsQuery, type Tab } from "./shared";

interface Props {
  user: M365User;
  open: boolean;
  tab: Tab;
  onTabChange: (tab: Tab) => void;
}

/** Barre d'onglets de la fiche, avec les compteurs (groupes, boîtes partagées, licences). */
export function TabNav({ user, open, tab, onTabChange }: Props) {
  const { settings } = useAdminSettings();

  // Mêmes options que l'onglet Groupes (monté en même temps) : React Query mutualise la requête
  const { data: userGroups } = useQuery({ ...userGroupsQuery(user.id), enabled: open });

  // Lecture seule du cache alimenté par l'onglet Boîtes partagées (qui seul déclenche les appels)
  const { data: sharedMailboxesStatus } = useQuery<UserSharedMailboxesResponse>({
    queryKey: ["user-shared-mailboxes", user.id],
    queryFn: () => apiFetch<UserSharedMailboxesResponse>(`/api/users/${user.id}/shared-mailboxes`),
    enabled: false,
  });
  const sharedMailboxes = sharedMailboxesStatus?.mailboxes;

  return (
    <div className="flex gap-1 pt-2 overflow-x-auto pb-0.5 scrollbar-none">
      {(
        [
          { id: "groups" as Tab,  label: `Groupes (${userGroups?.length ?? 0})`, icon: <Users   className="h-3 w-3 inline mr-1" /> },
          { id: "mailboxes" as Tab, label: sharedMailboxes ? `Boîtes partagées (${sharedMailboxes.length})` : "Boîtes partagées", icon: <Inbox className="h-3 w-3 inline mr-1" /> },
          { id: "licenses" as Tab, label: `Licences (${user.assignedLicenses.length})`, icon: <Shield className="h-3 w-3 inline mr-1" /> },
          { id: "signins" as Tab, label: "Connexions", icon: <Wifi    className="h-3 w-3 inline mr-1" /> },
          { id: "absence" as Tab, label: "Absence",    icon: <BellOff className="h-3 w-3 inline mr-1" /> },
          ...(settings.showUserRoles ? [{ id: "roles" as Tab, label: "Rôles AD", icon: <Crown className="h-3 w-3 inline mr-1" /> }] : []),
        ] as { id: Tab; label: string; icon: React.ReactNode }[]
      ).map(({ id: t, label, icon }) => (
        <button
          key={t}
          onClick={() => onTabChange(t)}
          className={`px-3 py-1.5 text-xs rounded-md font-medium transition-colors whitespace-nowrap ${
            tab === t ? "bg-primary text-white" : "text-foreground/60 hover:bg-foreground/5"
          }`}
        >
          {icon}{label}
        </button>
      ))}
    </div>
  );
}
