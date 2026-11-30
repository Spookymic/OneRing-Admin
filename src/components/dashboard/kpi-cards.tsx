"use client";

import Link from "next/link";
import { Users, TrendingUp, Crown, ChevronRight, ShieldCheck, UserCog } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { DashboardData } from "./use-dashboard-data";

function StatCard({
  title,
  value,
  sub,
  icon: Icon,
  loading,
  href,
}: {
  title: string;
  value: string | number;
  sub?: string;
  icon: React.ElementType;
  loading?: boolean;
  /** Rend la carte cliquable (ex. vers le rapport détaillé). */
  href?: string;
}) {
  const card = (
    <Card className={`relative p-5 flex items-start gap-4 h-full ${href ? "transition-colors hover:bg-foreground/5" : ""}`}>
      <div className="p-2 rounded-lg bg-primary/10">
        <Icon className="h-5 w-5 text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-foreground/60">{title}</p>
        {loading ? (
          <Skeleton className="h-7 w-16 mt-1" />
        ) : (
          <p className="text-2xl font-bold mt-0.5">{value}</p>
        )}
        {sub && !loading && <p className="text-xs text-foreground/40 mt-0.5">{sub}</p>}
      </div>
      {href && <ChevronRight className="absolute top-5 right-5 h-4 w-4 text-foreground/30" />}
    </Card>
  );
  return href ? (
    <Link href={href} title="Ouvrir le rapport détaillé" className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      {card}
    </Link>
  ) : card;
}

type KpiCardsProps = Pick<
  DashboardData,
  | "userStats" | "usersLoading" | "groupStats" | "groupsLoading"
  | "mfaStats" | "mfaReport" | "mfaLoading" | "mfaError"
  | "adminStats" | "adminsWithoutMfa" | "adminLoading" | "adminError"
>;

/** Cartes KPI : utilisateurs, groupes, licences, MFA internes, administrateurs. */
export function KpiCards({
  userStats, usersLoading, groupStats, groupsLoading,
  mfaStats, mfaReport, mfaLoading, mfaError,
  adminStats, adminsWithoutMfa, adminLoading, adminError,
}: KpiCardsProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-4">
      <StatCard
        title="Utilisateurs"
        value={userStats?.total ?? 0}
        sub={`${userStats?.active ?? 0} actifs · ${userStats?.disabled ?? 0} désactivés`}
        icon={Users}
        loading={usersLoading}
      />
      <StatCard
        title="Groupes"
        value={groupStats?.total ?? 0}
        sub={`${groupStats?.unified ?? 0} M365 · ${groupStats?.security ?? 0} sécurité`}
        icon={Crown}
        loading={groupsLoading}
      />
      <StatCard
        title="Comptes sous licence"
        value={userStats?.licensed ?? 0}
        sub={`${
          userStats
            ? Math.round((userStats.licensed / Math.max(userStats.total, 1)) * 100)
            : 0
        } % du total`}
        icon={TrendingUp}
        loading={usersLoading}
      />
      <StatCard
        title="MFA activé — internes"
        value={mfaStats ? `${mfaStats.internal.percent} %` : "—"}
        sub={
          mfaStats
            ? `Internes ${mfaStats.internal.enabled}/${mfaStats.internal.total} · ` +
              `Invités ${mfaStats.guest.percent} % (${mfaStats.guest.enabled}/${mfaStats.guest.total})`
            : mfaError
              ? "Indisponible"
              : mfaReport && !mfaReport.supported
                ? "Indisponible (droits ou licence)"
                : undefined
        }
        icon={ShieldCheck}
        loading={mfaLoading || usersLoading}
        href="/dashboard/reports?report=mfa-status"
      />
      <StatCard
        title="Administrateurs"
        value={adminStats?.users ?? "—"}
        sub={
          adminStats
            ? `${adminStats.globalAdmins} admin. généraux` +
              (adminsWithoutMfa != null ? ` · ${adminsWithoutMfa} sans MFA` : "")
            : adminError ? "Indisponible" : undefined
        }
        icon={UserCog}
        loading={adminLoading}
        href="/dashboard/reports?report=admin-accounts"
      />
    </div>
  );
}
