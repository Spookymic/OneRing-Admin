"use client";

import Link from "next/link";
import { Users, Crown, CheckCircle, XCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ACCOUNT_TYPE_CONFIG } from "@/lib/account-types";
import { ExportBtn } from "./dashboard-frame";
import type { GroupStats, TypeCounts, UserStats } from "./use-dashboard-data";

/** Description de la règle de classification pour chaque type de compte */
const ACCOUNT_TYPE_HINT: Record<string, string> = {
  user: "Member actif avec au moins une licence",
  guest: "userType = Guest (compte externe invité)",
  shared: "Member désactivé ou sans licence, avec une adresse mail",
  room: "UPN ou nom contient : salle, room, conf, meeting…",
  equipment: "UPN ou nom contient : equip, imprimante, projecteur…",
  service: "Member sans licence et sans mail (compte technique)",
  disabled: "accountEnabled = false, avec licences actives ou sans mail",
};

const typeLabel = (t: string) => ACCOUNT_TYPE_CONFIG[t as keyof typeof ACCOUNT_TYPE_CONFIG]?.label;

/** « 12 utilisateur, 3 boîte partagée… » : répartition par type, la plus fréquente d'abord. */
const breakdownText = (counts: TypeCounts) =>
  Object.entries(counts)
    .sort((a, b) => b[1]! - a[1]!)
    .map(([t, n]) => `${n} ${typeLabel(t)?.toLowerCase() ?? t}`)
    .join(", ");

function SkeletonList({ count, className }: { count: number; className: string }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className={className} />
      ))}
    </div>
  );
}

/** Grille d'analyse : types de comptes, types de groupes, santé des comptes. */
export function AnalysisGrid({
  usersLoading,
  usersCount,
  accountTypeBreakdown,
  groupsLoading,
  groupStats,
  userStats,
  activeByType,
  disabledByType,
  guestWithLicense,
  onExportSynthese,
}: {
  usersLoading: boolean;
  /** Nombre total de comptes (undefined tant que l'annuaire n'est pas chargé). */
  usersCount: number | undefined;
  accountTypeBreakdown: Record<string, number> | null;
  groupsLoading: boolean;
  groupStats: GroupStats | null;
  userStats: UserStats | null;
  activeByType: TypeCounts | null;
  disabledByType: TypeCounts | null;
  guestWithLicense: number;
  onExportSynthese: () => void;
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Répartition types de comptes */}
      <Card className="p-5">
        <h3 className="font-semibold text-sm mb-1 flex items-center gap-2">
          <Users className="h-4 w-4 text-primary" />
          Types de comptes
          <ExportBtn onClick={onExportSynthese} title="Exporter la synthèse (Excel)" />
        </h3>
        <p className="text-xs text-foreground/40 mb-4">
          Chaque compte reçoit un seul type primaire. Survolez un type pour voir le critère de classification.
        </p>
        {usersLoading ? (
          <SkeletonList count={4} className="h-6 w-full" />
        ) : accountTypeBreakdown ? (
          <div className="space-y-2.5">
            {Object.entries(accountTypeBreakdown)
              .sort((a, b) => b[1] - a[1])
              .map(([type, count]) => {
                const pct = Math.round((count / (usersCount ?? 1)) * 100);
                return (
                  <div key={type}>
                    <Link href={`/dashboard/users?type=${type}`}>
                      <div
                        className="flex items-center justify-between text-sm mb-1 cursor-pointer hover:text-primary transition-colors group"
                        title={ACCOUNT_TYPE_HINT[type] ?? ""}
                      >
                        <span className="text-foreground/70 group-hover:text-primary">{typeLabel(type) ?? type}</span>
                        <span className="text-foreground/50 tabular-nums group-hover:text-primary">{count}</span>
                      </div>
                    </Link>
                    <div className="h-1.5 bg-foreground/8 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
          </div>
        ) : null}
      </Card>

      {/* Répartition groupes */}
      <Card className="p-5">
        <h3 className="font-semibold text-sm mb-4 flex items-center gap-2">
          <Crown className="h-4 w-4 text-primary" />
          Types de groupes
        </h3>
        {groupsLoading ? (
          <SkeletonList count={3} className="h-6 w-full" />
        ) : groupStats ? (
          <div className="space-y-2.5">
            {[
              { label: "Microsoft 365", count: groupStats.unified, color: "bg-primary", type: "unified" },
              { label: "Sécurité", count: groupStats.security, color: "bg-[#01031B]", type: "security" },
              { label: "Distribution", count: groupStats.distribution, color: "bg-primary", type: "distribution" },
            ].map(({ label, count, color, type }) => {
              const pct = Math.round(
                (count / Math.max(groupStats.total, 1)) * 100
              );
              return (
                <div key={label}>
                  <Link href={`/dashboard/groups?type=${type}`}>
                    <div className="flex items-center justify-between text-sm mb-1 cursor-pointer group">
                      <span className="text-foreground/70 group-hover:text-primary transition-colors">{label}</span>
                      <span className="text-foreground/50 tabular-nums group-hover:text-primary transition-colors">{count}</span>
                    </div>
                  </Link>
                  <div className="h-1.5 bg-foreground/8 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${color} rounded-full`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </Card>

      {/* Statut des comptes */}
      <Card className="p-5">
        <h3 className="font-semibold text-sm mb-4 flex items-center gap-2">
          <CheckCircle className="h-4 w-4 text-primary" />
          Santé des comptes
        </h3>
        {usersLoading ? (
          <SkeletonList count={2} className="h-14 w-full" />
        ) : userStats ? (
          <div className="space-y-3">
            <Link href="/dashboard/users?status=active">
              <div className="flex items-center gap-3 p-3 bg-green-50 dark:bg-green-950/40 rounded-lg hover:bg-green-100 transition-colors cursor-pointer">
                <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400 shrink-0" />
                <div className="min-w-0">
                  <p className="font-bold text-green-700 dark:text-green-300 text-lg leading-none">{userStats.active}</p>
                  <p className="text-xs text-green-600 dark:text-green-400 mt-0.5">Actifs</p>
                  {activeByType && Object.keys(activeByType).length > 0 && (
                    <p className="text-xs text-green-500 mt-1 leading-snug">
                      dont{" "}
                      {breakdownText(activeByType)}
                    </p>
                  )}
                </div>
                <span className="ml-auto text-sm font-semibold text-green-600 dark:text-green-400 shrink-0">
                  {Math.round((userStats.active / Math.max(userStats.total, 1)) * 100)} %
                </span>
              </div>
            </Link>
            <Link href="/dashboard/users?status=disabled">
              <div className="flex items-center gap-3 p-3 bg-red-50 dark:bg-red-950/40 rounded-lg hover:bg-red-100 transition-colors cursor-pointer">
                <XCircle className="h-5 w-5 text-red-500 shrink-0" />
                <div className="min-w-0">
                  <p className="font-bold text-red-600 text-lg leading-none">{userStats.disabled}</p>
                  <p className="text-xs text-red-500 mt-0.5">Désactivés</p>
                  {disabledByType && Object.keys(disabledByType).length > 0 && (
                    <p className="text-xs text-red-400 mt-1 leading-snug">
                      dont{" "}
                      {breakdownText(disabledByType)}
                    </p>
                  )}
                </div>
                <span className="ml-auto text-sm font-semibold text-red-500 shrink-0">
                  {Math.round((userStats.disabled / Math.max(userStats.total, 1)) * 100)} %
                </span>
              </div>
            </Link>
            {userStats.guests > 0 && (
              <Link href="/dashboard/users?type=guest">
                <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer">
                  <Users className="h-5 w-5 text-gray-500 dark:text-gray-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-bold text-gray-600 dark:text-gray-400 text-lg leading-none">{userStats.guests}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Invités</p>
                    <p className="text-xs text-gray-400 mt-1 leading-snug">
                      {guestWithLicense > 0
                        ? `dont ${guestWithLicense} avec licence · ${userStats.guests - guestWithLicense} sans licence`
                        : "aucun avec licence"}
                    </p>
                  </div>
                </div>
              </Link>
            )}
          </div>
        ) : null}
      </Card>
    </div>
  );
}
