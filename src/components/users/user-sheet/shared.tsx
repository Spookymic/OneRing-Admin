"use client";

import { queryOptions } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react";
import { Notice } from "@/components/ui/notice";
import { apiFetch } from "@/lib/api";
import { GROUP_TYPE_SHORT, groupTypeOf } from "@/lib/group-kinds";
import type { M365User, M365UserGroup } from "@/services/graph/users";

/** Onglets de la fiche utilisateur. */
export type Tab = "groups" | "mailboxes" | "licenses" | "signins" | "roles" | "absence";

/**
 * Props communes des onglets. Les onglets restent montés tant que la fiche l'est (leur état local
 * survit au changement d'onglet, comme lorsqu'il vivait dans la fiche) : `active` indique s'il est
 * affiché ; ses requêtes ne partent que si la fiche est ouverte (`open`) et l'onglet affiché.
 */
export interface TabProps {
  user: M365User;
  open: boolean;
  active: boolean;
}

/** Groupes de l'utilisateur : partagé entre l'onglet Groupes et son libellé (compteur). */
export const userGroupsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["user-groups", userId],
    queryFn: () => apiFetch<M365UserGroup[]>(`/api/users/${userId}/groups`),
  });

const GROUP_BADGE_VARIANT = { unified: "default", distribution: "secondary", security: "outline", sharedMailbox: "outline" } as const;

export function getGroupTypeLabel(group: M365UserGroup) {
  const type = groupTypeOf(group);
  return { label: GROUP_TYPE_SHORT[type], variant: GROUP_BADGE_VARIANT[type] };
}

export function PermissionWarning({ message }: { message: string }) {
  return (
    <Notice className="rounded-lg">
      <div className="flex items-center gap-2 font-medium text-amber-700 dark:text-amber-300 mb-1">
        <AlertCircle className="h-4 w-4 shrink-0" />
        Permission manquante
      </div>
      <p className="text-amber-600 text-xs">{message}</p>
    </Notice>
  );
}
