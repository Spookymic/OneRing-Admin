"use client";

import Link from "next/link";
import { AlertTriangle, TrendingUp, Users } from "lucide-react";
import type { M365User } from "@/services/graph/users";
import { formatDate, timeAgo } from "@/lib/format";
import { ALERT_TONE, ExportBtn, SectionTitle, UserRowButton } from "./dashboard-frame";
import type { InactiveGuest, InactiveUsersResponse, LicenseConflict } from "./use-dashboard-data";

/*
 * Cadres listant des comptes (licences récupérables, invités inactifs, licences en conflit) :
 * chaque ligne ouvre la fiche du compte sur l'onglet Licences.
 */

const lastAccess = (iso: string | null) => (iso ? `dernier accès ${formatDate(iso)}` : "jamais connecté");
const createdAgo = (iso: string | null | undefined) => (iso ? ` · créé ${timeAgo(iso)}` : "");

const MoreLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="inline-block text-xs font-medium underline underline-offset-2 mt-1 hover:opacity-80">
    {children}
  </Link>
);

/** Cadre « Optimisation des licences » : licences sur comptes désactivés et inactifs. */
export function LicenseOptimizationPanel({
  wastedTotal,
  wastedFromDisabled,
  wastedFromInactive,
  inactiveData,
  users,
  onOpenUser,
  onExport,
}: {
  wastedTotal: number;
  wastedFromDisabled: number;
  wastedFromInactive: number;
  inactiveData: InactiveUsersResponse | undefined;
  /** Annuaire complet, pour la date de création des comptes inactifs. */
  users: M365User[] | undefined;
  onOpenUser: (userId: string) => void;
  onExport: () => void;
}) {
  const inactiveUsers = inactiveData?.users ?? [];
  return (
    <div>
      <SectionTitle icon={TrendingUp} iconClassName="text-amber-500">
        Optimisation des licences
        <ExportBtn onClick={onExport} />
      </SectionTitle>
      <div className={`rounded-lg border px-4 py-3 ${ALERT_TONE.amber}`}>
        <p className="text-sm font-medium">≈ {wastedTotal} licence(s) récupérable(s)</p>
        <p className="text-xs opacity-80 mb-2">
          {wastedFromDisabled} sur comptes désactivés · {wastedFromInactive} sur comptes inactifs
          {inactiveData && !inactiveData.supported ? " (connexions indisponibles — Entra Premium requis)" : ""}
        </p>
        {inactiveUsers.length > 0 && (
          <>
            <p className="text-xs font-medium mb-1">
              Comptes inactifs (licenciés, &gt; {inactiveData?.days ?? 90} j sans connexion)
            </p>
            <div className="space-y-0.5">
              {inactiveUsers.slice(0, 10).map((iu) => (
                <UserRowButton
                  key={iu.id}
                  displayName={iu.displayName}
                  userPrincipalName={iu.userPrincipalName}
                  onClick={() => onOpenUser(iu.id)}
                  detail={
                    <>
                      {lastAccess(iu.lastSignIn)}
                      {createdAgo(users?.find((u) => u.id === iu.id)?.createdDateTime)}
                    </>
                  }
                />
              ))}
              <MoreLink href="/dashboard/inactive-users">Voir tous les utilisateurs inactifs →</MoreLink>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Cadre « Invités inactifs » (10 premiers). */
export function InactiveGuestsPanel({
  guests,
  days,
  onOpenUser,
  onExport,
}: {
  guests: InactiveGuest[];
  days: number | undefined;
  onOpenUser: (userId: string) => void;
  onExport: () => void;
}) {
  return (
    <div>
      <SectionTitle icon={Users} iconClassName="text-amber-500">
        Invités inactifs ({guests.length})
        <ExportBtn onClick={onExport} />
      </SectionTitle>
      <div className={`rounded-lg border px-4 py-3 ${ALERT_TONE.amber}`}>
        <p className="text-xs mb-2 opacity-80">
          Comptes invités sans connexion depuis &gt; {days ?? 90} j — candidats au nettoyage.
        </p>
        <div className="space-y-0.5">
          {guests.slice(0, 10).map((g) => (
            <UserRowButton
              key={g.id}
              displayName={g.displayName}
              userPrincipalName={g.userPrincipalName}
              onClick={() => onOpenUser(g.id)}
              detail={
                <>
                  {lastAccess(g.lastSignIn)}
                  {createdAgo(g.createdDateTime)}
                </>
              }
            />
          ))}
          <MoreLink href="/dashboard/inactive-guests">Voir tous les invités inactifs →</MoreLink>
        </div>
      </div>
    </div>
  );
}

/** Cadre « Licences en conflit » : licence assignée en direct et via un groupe (10 premiers). */
export function LicenseConflictsPanel({
  conflicts,
  skuName,
  onOpenUser,
  onExport,
}: {
  conflicts: LicenseConflict[];
  skuName: (skuId: string) => string;
  onOpenUser: (userId: string) => void;
  onExport: () => void;
}) {
  return (
    <div>
      <SectionTitle icon={AlertTriangle} iconClassName="text-amber-500">
        Licences en conflit ({conflicts.length})
        <ExportBtn onClick={onExport} />
      </SectionTitle>
      <div className={`rounded-lg border px-4 py-3 ${ALERT_TONE.amber}`}>
        <p className="text-xs mb-2 opacity-80">
          Licence assignée à la fois en direct et via un groupe (doublon — une affectation peut être retirée).
        </p>
        <div className="space-y-0.5">
          {conflicts.slice(0, 10).map((c) => (
            <UserRowButton
              key={c.id}
              displayName={c.displayName}
              userPrincipalName={c.userPrincipalName}
              onClick={() => onOpenUser(c.id)}
              detail={c.skuIds.map(skuName).join(", ")}
              detailClassName="shrink-0 opacity-70 truncate max-w-[45%]"
            />
          ))}
          {conflicts.length > 10 && (
            <p className="text-xs opacity-70">+{conflicts.length - 10} autres</p>
          )}
        </div>
      </div>
    </div>
  );
}
