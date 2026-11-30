"use client";

import { useQuery } from "@tanstack/react-query";
import { groupsQuery, skusQuery, usersQuery } from "@/hooks/use-directory";
import { mfaReportQuery, adminReportQuery } from "@/hooks/use-identity-reports";
import type { M365User } from "@/services/graph/users";
import type { GroupType } from "@/services/graph/groups";
import type { SubscribedSku } from "@/services/graph/licenses";
import { detectAccountType } from "@/lib/account-types";
import { getSkuFriendlyName } from "@/lib/license-names";
import { apiFetch } from "@/lib/api";
import type { AuditLogEntry } from "@/lib/audit-types";
import { summarizeAdmins, summarizeMfaByOrigin } from "@/lib/identity-reports";
import { GLOBAL_ADMIN_RECOMMENDED_MAX } from "@/lib/security-posture";
import type { UsageStatus } from "@/lib/credential-usage";
import { useDismissedAnomalies } from "./dismissed-anomalies";

// ── Types des réponses des routes d'anomalies ─────────────────────

/** Groupe tel que renvoyé par les routes d'anomalies. */
export type GroupRef = { id: string; displayName: string; type: GroupType };
export type OwnedGroup = GroupRef & { mail: string | null };
/** Compte désactivé / partagé : groupes dont il est membre et propriétaire (memberOf côté serveur). */
export type OrphanInfo = { id: string; groups: string[]; ownedGroups: OwnedGroup[] };
/** Groupe dont un propriétaire est un compte désactivé (vue group-centric). */
export type DisabledOwnerGroup = OwnedGroup & {
  owners: { id: string; displayName: string; userPrincipalName: string | null }[];
};
export type InactiveUser = { id: string; displayName: string; userPrincipalName: string; licenseCount: number; lastSignIn: string | null };
export type InactiveUsersResponse = { supported: boolean; days: number; users: InactiveUser[] };
export type ExpiringCredential = {
  appObjectId: string; appId: string; appName: string; type: "secret" | "certificate";
  name: string | null; endDateTime: string; daysLeft: number; usage?: UsageStatus;
};
export type InactiveGuest = { id: string; displayName: string; userPrincipalName: string; lastSignIn: string | null; createdDateTime: string | null };
export type InactiveGuestsResponse = { supported: boolean; days: number; guests: InactiveGuest[] };
export type LicenseConflict = { id: string; displayName: string; userPrincipalName: string; skuIds: string[] };

export type Severity = "high" | "medium" | "low";

export interface Anomaly {
  id: string;
  label: string;
  hint: string;
  users: M365User[];
  severity: Severity;
}

/** Anomalie affichée : comptes à traiter et comptes marqués comme normaux. */
export interface VisibleAnomaly extends Anomaly {
  activeUsers: M365User[];
  dismissedUsers: M365User[];
}

export type UserStats = { total: number; active: number; disabled: number; guests: number; licensed: number };
export type GroupStats = { total: number; unified: number; security: number; distribution: number };
export type TypeCounts = Partial<Record<string, number>>;

const SEVERITY_RANK = { high: 0, medium: 1, low: 2 } as const;

const ANOMALY_STALE = 5 * 60 * 1000;
const REPORT_STALE = 10 * 60 * 1000;

/** Libellé lisible d'un SKU (nom commercial), ou son identifiant s'il est inconnu. */
export function skuDisplayName(skus: SubscribedSku[] | undefined, skuId: string): string {
  const sku = skus?.find((s) => s.skuId === skuId);
  return sku ? getSkuFriendlyName(sku.skuPartNumber) : skuId;
}

/** Répartition par type primaire de compte (detectAccountType). */
function countByType(users: M365User[]): Record<string, number> {
  const counts: Record<string, number> = {};
  users.forEach((u) => {
    const t = detectAccountType(u);
    counts[t] = (counts[t] ?? 0) + 1;
  });
  return counts;
}

const isResourceType = (u: M365User) => {
  const t = detectAccountType(u);
  return t === "shared" || t === "room" || t === "equipment";
};

/**
 * Données du tableau de bord : requêtes React Query (clés partagées avec les autres écrans)
 * et valeurs dérivées (statistiques, licences récupérables, anomalies filtrées des éléments masqués).
 */
export function useDashboardData() {
  const dismissal = useDismissedAnomalies();
  const { dismissed } = dismissal;

  const { data: users, isLoading: usersLoading } = useQuery({ ...usersQuery });
  const { data: groups, isLoading: groupsLoading } = useQuery({ ...groupsQuery });
  const { data: skus, isLoading: skusLoading } = useQuery({ ...skusQuery });

  const { data: auditLogs, isLoading: auditLoading } = useQuery({
    queryKey: ["audit"],
    queryFn: () => apiFetch<AuditLogEntry[]>("/api/audit"),
    refetchInterval: 60000,
  });

  // Comptes désactivés / partagés encore membres de groupes (memberOf récupéré côté serveur)
  const { data: orphanGroups } = useQuery<OrphanInfo[]>({
    queryKey: ["orphan-groups"],
    queryFn: () => apiFetch<OrphanInfo[]>("/api/anomalies/orphans"),
    staleTime: ANOMALY_STALE,
  });
  const orphanGroupMap = new Map((orphanGroups ?? []).map((o) => [o.id, o]));
  const hasMemberships = (id: string) => (orphanGroupMap.get(id)?.groups.length ?? 0) > 0;
  const ownsGroups = (id: string) => (orphanGroupMap.get(id)?.ownedGroups.length ?? 0) > 0;

  // Groupes signalés par une anomalie de groupe, hors éléments masqués (anomalie entière ou groupe)
  const notDismissed = <T extends { id: string }>(anomalyId: string, list: T[] | undefined) =>
    (list ?? []).filter((g) => !dismissed.has(anomalyId) && !dismissed.has(`${anomalyId}:${g.id}`));

  // Groupes M365/Sécurité sans propriétaire
  const { data: ownerlessGroups } = useQuery<GroupRef[]>({
    queryKey: ["ownerless-groups"],
    queryFn: () => apiFetch<GroupRef[]>("/api/anomalies/ownerless"),
    staleTime: ANOMALY_STALE,
  });
  const activeOwnerless = notDismissed("group-no-owner", ownerlessGroups);

  // Groupes dont un propriétaire est un compte désactivé (vue group-centric)
  const { data: disabledOwnerGroups } = useQuery<DisabledOwnerGroup[]>({
    queryKey: ["disabled-owners"],
    queryFn: () => apiFetch<DisabledOwnerGroup[]>("/api/anomalies/disabled-owners"),
    staleTime: ANOMALY_STALE,
  });
  const activeDisabledOwners = notDismissed("group-disabled-owner", disabledOwnerGroups);

  // Groupes M365/Sécurité sans aucun membre
  const { data: emptyGroups } = useQuery<GroupRef[]>({
    queryKey: ["empty-groups"],
    queryFn: () => apiFetch<GroupRef[]>("/api/anomalies/empty-groups"),
    staleTime: ANOMALY_STALE,
  });
  const activeEmpty = notDismissed("group-empty", emptyGroups);

  // Utilisateurs inactifs (licenciés, sans connexion récente) — best-effort (Entra Premium)
  const { data: inactiveData } = useQuery<InactiveUsersResponse>({
    queryKey: ["inactive-users"],
    queryFn: () => apiFetch<InactiveUsersResponse>("/api/anomalies/inactive-users"),
    staleTime: REPORT_STALE,
  });
  const inactiveUsers = inactiveData?.users ?? [];

  // Certificats / secrets d'app registrations expirant bientôt
  // usage=1 : dernière utilisation, pour distinguer « à renouveler » de « à supprimer plutôt »
  const { data: credData } = useQuery<{ supported: boolean; credentials: ExpiringCredential[] }>({
    queryKey: ["expiring-credentials", "usage"],
    queryFn: () => apiFetch<{ supported: boolean; credentials: ExpiringCredential[] }>("/api/security/expiring-credentials?usage=1"),
    staleTime: REPORT_STALE,
  });
  const expiringCreds = credData?.credentials ?? [];

  // Licences gaspillées : comptes désactivés + inactifs encore licenciés
  const disabledLicensedUsers = (users ?? []).filter((u) => !u.accountEnabled && u.assignedLicenses.length > 0);
  const wastedFromDisabled = disabledLicensedUsers.reduce((s, u) => s + u.assignedLicenses.length, 0);
  const wastedFromInactive = inactiveUsers.reduce((s, u) => s + u.licenseCount, 0);
  const wastedTotal = wastedFromDisabled + wastedFromInactive;

  // Invités inactifs
  const { data: inactiveGuestsData } = useQuery<InactiveGuestsResponse>({
    queryKey: ["inactive-guests"],
    queryFn: () => apiFetch("/api/anomalies/inactive-guests"),
    staleTime: REPORT_STALE,
  });
  const inactiveGuests = inactiveGuestsData?.guests ?? [];

  // Licences en conflit (direct + via groupe)
  const { data: licenseConflictsData } = useQuery<LicenseConflict[]>({
    queryKey: ["license-conflicts"],
    queryFn: () => apiFetch("/api/anomalies/license-conflicts"),
    staleTime: REPORT_STALE,
  });
  const licenseConflicts = licenseConflictsData ?? [];
  const skuName = (skuId: string) => skuDisplayName(skus, skuId);

  const userStats: UserStats | null = users
    ? {
        total: users.length,
        active: users.filter((u) => u.accountEnabled).length,
        disabled: users.filter((u) => !u.accountEnabled).length,
        guests: users.filter((u) => u.userType === "Guest").length,
        licensed: users.filter((u) => u.assignedLicenses.length > 0).length,
      }
    : null;

  // MFA (périmètre : comptes utilisateurs actifs) et comptes administrateurs — partagés avec Rapports
  const { data: mfaReport, isLoading: mfaLoading, isError: mfaError } = useQuery(mfaReportQuery);
  const { data: adminReport, isLoading: adminLoading, isError: adminError } = useQuery(adminReportQuery);
  const usersById = new Map((users ?? []).map((u) => [u.id, u]));
  // Différentiel internes (comptes utilisateurs actifs) / invités activés
  const mfaStats = mfaReport?.supported && users ? summarizeMfaByOrigin(mfaReport.users, usersById) : null;
  const adminStats = adminReport ? summarizeAdmins(adminReport.assignments) : null;
  const adminsWithoutMfaIds =
    adminStats && mfaReport?.supported
      ? (() => {
          const mfaById = new Map(mfaReport.users.map((r) => [r.id, r.mfaRegistered]));
          return adminStats.userIds.filter(
            (id) => usersById.get(id)?.accountEnabled === true && mfaById.get(id) === false
          );
        })()
      : [];
  const adminsWithoutMfa = adminStats && mfaReport?.supported ? adminsWithoutMfaIds.length : null;
  const usersFromIds = (ids: string[]) => ids.map((id) => usersById.get(id)).filter((u): u is M365User => !!u);

  // Vraies boîtes partagées (pont Exchange) — même cache que l'écran Boîtes partagées.
  // Indisponible (pont arrêté, pas de rôle Exchange) : seules salles/équipements sont contrôlés.
  const { data: sharedMailboxes } = useQuery<{ id: string }[]>({
    queryKey: ["shared-mailboxes"],
    queryFn: () => apiFetch<{ id: string }[]>("/api/mailboxes"),
    staleTime: REPORT_STALE,
    retry: false,
  });
  const sharedMailboxIds = sharedMailboxes ? new Set(sharedMailboxes.map((m) => m.id)) : null;

  // Répartition des comptes désactivés / actifs (accountEnabled) par type primaire
  const disabledByType: TypeCounts | null = users ? countByType(users.filter((u) => !u.accountEnabled)) : null;
  const activeByType: TypeCounts | null = users ? countByType(users.filter((u) => u.accountEnabled)) : null;

  // Invités avec/sans licence
  const guestWithLicense = users
    ? users.filter((u) => u.userType === "Guest" && u.assignedLicenses.length > 0).length
    : 0;

  const groupStats: GroupStats | null = groups
    ? {
        total: groups.length,
        unified: groups.filter((g) => g.type === "unified").length,
        security: groups.filter((g) => g.type === "security").length,
        distribution: groups.filter((g) => g.type === "distribution").length,
      }
    : null;

  const accountTypeBreakdown = users ? countByType(users) : null;

  const allAnomalies: Anomaly[] = users
    ? ([
        {
          id: "disabled-licensed",
          label: "Comptes désactivés avec une licence active",
          hint: "Ces licences sont consommées sans utilité.",
          users: users.filter((u) => !u.accountEnabled && u.assignedLicenses.length > 0),
          severity: "high",
        },
        {
          id: "guest-licensed",
          label: "Comptes invités avec une licence assignée",
          hint: "Vérifier si la licence est intentionnelle.",
          users: users.filter((u) => u.userType === "Guest" && u.assignedLicenses.length > 0),
          severity: "medium",
        },
        {
          id: "shared-licensed",
          label: "Boîtes partagées / salles avec une licence",
          hint: "Les boîtes partagées n'ont pas besoin de licence Exchange.",
          users: users.filter((u) => isResourceType(u) && u.assignedLicenses.length > 0),
          severity: "low",
        },
        {
          id: "disabled-with-groups",
          label: "Comptes désactivés encore membres de groupes",
          hint: "À retirer des groupes lors de l'offboarding (accès résiduels).",
          users: users.filter((u) => !u.accountEnabled && hasMemberships(u.id)),
          severity: "high",
        },
        {
          id: "disabled-owns-group",
          label: "Comptes désactivés propriétaires d'un groupe",
          hint: "Un propriétaire désactivé ne peut plus gérer le groupe — réattribuer la propriété.",
          users: users.filter((u) => !u.accountEnabled && ownsGroups(u.id)),
          severity: "high",
        },
        {
          id: "shared-with-groups",
          label: "Boîtes partagées / salles encore membres de groupes",
          hint: "Vérifier l'appartenance aux groupes de ces ressources.",
          users: users.filter((u) => u.accountEnabled && isResourceType(u) && hasMemberships(u.id)),
          severity: "low",
        },
        // ── Alertes de sécurité (rôles, MFA, connexion des ressources) ──
        {
          id: "admins-no-mfa",
          label: "Administrateurs sans MFA",
          hint: "Comptes activés détenant un rôle Entra sans aucune méthode MFA enregistrée : risque majeur de prise de contrôle du tenant.",
          users: usersFromIds(adminsWithoutMfaIds),
          severity: "high",
        },
        {
          id: "admins-disabled",
          label: "Comptes désactivés détenant encore un rôle d'administrateur",
          hint: "Retirer le rôle lors de l'offboarding : une réactivation du compte rendrait immédiatement les droits.",
          users: usersFromIds(adminStats?.disabledUserIds ?? []),
          severity: "high",
        },
        {
          id: "too-many-global-admins",
          label: `administrateurs généraux — Microsoft recommande d'en avoir moins de ${GLOBAL_ADMIN_RECOMMENDED_MAX}`,
          hint: "Réduire au strict nécessaire (2 à 4, dont un compte de secours) et attribuer des rôles moins privilégiés aux autres.",
          users:
            adminStats && adminStats.globalAdmins >= GLOBAL_ADMIN_RECOMMENDED_MAX
              ? usersFromIds(adminStats.globalAdminIds)
              : [],
          severity: "medium",
        },
        {
          id: "resource-signin-enabled",
          label: "Boîtes partagées / salles dont la connexion est autorisée",
          hint: "Ces comptes n'ont pas besoin de se connecter : un mot de passe utilisable est une porte d'entrée. Bloquer la connexion (désactiver le compte) ne coupe pas la boîte aux lettres.",
          users: users.filter((u) => {
            if (!u.accountEnabled) return false;
            if (sharedMailboxIds?.has(u.id)) return true;
            const t = detectAccountType(u);
            return t === "room" || t === "equipment";
          }),
          severity: "medium",
        },
      ] satisfies Anomaly[]).filter((a) => a.users.length > 0)
    : [];

  // Filtre : anomalies entières ignorées OU avec tous les users ignorés
  const anomalies: VisibleAnomaly[] = allAnomalies
    .filter((a) => !dismissed.has(a.id))
    .map((a) => ({
      ...a,
      activeUsers: a.users.filter((u) => !dismissed.has(`${a.id}:${u.id}`)),
      dismissedUsers: a.users.filter((u) => dismissed.has(`${a.id}:${u.id}`)),
    }))
    .filter((a) => a.activeUsers.length > 0)
    // Les plus graves d'abord (tri stable : l'ordre de déclaration est conservé à gravité égale)
    .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);

  const totalDismissed =
    allAnomalies.filter((a) => dismissed.has(a.id)).length +
    allAnomalies.flatMap((a) => a.users.filter((u) => dismissed.has(`${a.id}:${u.id}`))).length;

  return {
    dismissal,
    users, usersLoading,
    groups, groupsLoading,
    skus, skusLoading, skuName,
    auditLogs, auditLoading,
    orphanGroupMap,
    ownerlessGroups, activeOwnerless,
    disabledOwnerGroups, activeDisabledOwners,
    emptyGroups, activeEmpty,
    inactiveData, inactiveUsers,
    expiringCreds,
    wastedFromDisabled, wastedFromInactive, wastedTotal,
    inactiveGuestsData, inactiveGuests,
    licenseConflicts,
    userStats, groupStats, accountTypeBreakdown, activeByType, disabledByType, guestWithLicense,
    mfaReport, mfaLoading, mfaError, mfaStats,
    adminLoading, adminError, adminStats, adminsWithoutMfa,
    allAnomalies, anomalies, totalDismissed,
  };
}

export type DashboardData = ReturnType<typeof useDashboardData>;
