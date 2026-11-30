"use client";

import { useQuery } from "@tanstack/react-query";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { ObjectInfo } from "@/components/common/object-info";
import { Badge } from "@/components/ui/badge";
import { SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { apiFetch } from "@/lib/api";
import type { AuthMethodsSummary, M365User } from "@/services/graph/users";

interface Props {
  user: M365User;
  open: boolean;
  currentEnabled: boolean;
}

/** En-tête de la fiche : identité, informations d'objet et pastilles (service, poste, statut, MFA). */
export function UserSummary({ user, open, currentEnabled }: Props) {
  // ── Statut MFA (méthodes d'authentification) ──────────────────────
  const { data: authMethods } = useQuery<AuthMethodsSummary>({
    queryKey: ["user-auth-methods", user.id],
    queryFn: () => apiFetch<AuthMethodsSummary>(`/api/users/${user.id}/auth-methods`),
    enabled: open,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  return (
    <>
      <SheetTitle className="text-lg">{user.displayName}</SheetTitle>
      <SheetDescription className="text-xs">{user.userPrincipalName}</SheetDescription>
      <ObjectInfo
        id={user.id}
        type="user"
        createdDateTime={user.createdDateTime}
        onPremisesSyncEnabled={user.onPremisesSyncEnabled}
        open={open}
      />
      <div className="flex flex-wrap gap-1 pt-1">
        {user.department && <Badge variant="secondary" className="text-xs">{user.department}</Badge>}
        {user.jobTitle && <Badge variant="outline" className="text-xs">{user.jobTitle}</Badge>}
        {user.officeLocation && <Badge variant="outline" className="text-xs">{user.officeLocation}</Badge>}
        {!currentEnabled && <Badge variant="destructive" className="text-xs">Désactivé</Badge>}
        {authMethods?.supported && (
          <span
            title={
              authMethods.methods.length
                ? "Méthodes : " + authMethods.methods.map((m) => m.label + (m.detail ? ` (${m.detail})` : "")).join(", ")
                : "Aucune méthode d'authentification forte enregistrée"
            }
          >
            <Badge
              variant={authMethods.mfaEnabled ? "default" : "destructive"}
              className="text-xs gap-1"
            >
              {authMethods.mfaEnabled
                ? <ShieldCheck className="h-3 w-3" />
                : <ShieldAlert className="h-3 w-3" />}
              {authMethods.mfaEnabled ? "MFA actif" : "MFA absent"}
            </Badge>
          </span>
        )}
      </div>
    </>
  );
}
