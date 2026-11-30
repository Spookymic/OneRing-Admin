"use client";

import { useState } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { M365User } from "@/services/graph/users";
import type { GroupWithType } from "@/hooks/use-directory";
import { UserGroupsSheet } from "@/components/users/user-groups-sheet";
import { GroupMembersSheet } from "@/components/groups/group-members-sheet";
import { SecurityPosturePanel } from "@/components/dashboard/security-posture-panel";
import { UsageCards } from "@/components/dashboard/usage-cards";
import { useDashboardData, type GroupRef } from "@/components/dashboard/use-dashboard-data";
import { KpiCards } from "@/components/dashboard/kpi-cards";
import { AnomaliesPanel } from "@/components/dashboard/anomalies-panel";
import { ManageAnomalyDialog } from "@/components/dashboard/manage-anomaly-dialog";
import { GroupAlertPanel } from "@/components/dashboard/group-alert-panel";
import { ExpiringCredentialsPanel } from "@/components/dashboard/expiring-credentials-panel";
import {
  LicenseOptimizationPanel, InactiveGuestsPanel, LicenseConflictsPanel,
} from "@/components/dashboard/user-alert-panels";
import { AnalysisGrid } from "@/components/dashboard/analysis-grid";
import { SkuGrid } from "@/components/dashboard/sku-grid";
import { RecentAudit } from "@/components/dashboard/recent-audit";
import {
  exportAll, exportSheet, buildAnomalies, buildAudit, buildCreds, buildDisabledOwners, buildEmpty,
  buildInactiveGuests, buildInactiveUsers, buildLicences, buildLicenseConflicts, buildOwnerless, buildSynthese,
} from "@/components/dashboard/dashboard-exports";

export default function DashboardPage() {
  const d = useDashboardData();
  const { dismissed, dismissAnomaly, dismissUser, restoreUser, restoreAll } = d.dismissal;

  const [manageAnomaly, setManageAnomaly] = useState<string | null>(null);
  const [anomalySheetUser, setAnomalySheetUser] = useState<M365User | null>(null);
  const [anomalySheetTab, setAnomalySheetTab] = useState<"groups" | "licenses">("licenses");
  const [groupSheet, setGroupSheet] = useState<GroupWithType | null>(null);

  function openUserLicenses(userId: string) {
    const full = d.users?.find((u) => u.id === userId);
    if (full) {
      setAnomalySheetTab("licenses");
      setAnomalySheetUser(full);
    }
  }

  /** Ouvre le panneau d'un groupe signalé (les attributs inconnus des routes d'anomalies sont neutres). */
  function openGroupSheet(g: GroupRef, mail: string | null = null) {
    setGroupSheet({
      id: g.id,
      displayName: g.displayName,
      type: g.type,
      mail,
      description: null,
      groupTypes: [],
      mailEnabled: false,
      securityEnabled: false,
      membershipRule: null,
    });
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Tableau de bord</h2>
          <p className="text-sm text-foreground/50 mt-0.5">Vue d&apos;ensemble du tenant Microsoft 365</p>
        </div>
        <div className="flex items-center gap-2 no-print">
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Download className="h-4 w-4 mr-2" />
            PDF
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportAll(d)}
            disabled={!d.users || !d.groups}
          >
            <Download className="h-4 w-4 mr-2" />
            Tout exporter (Excel)
          </Button>
        </div>
      </div>

      {/* KPIs */}
      <KpiCards {...d} />

      {/* Usage : adoption Copilot, espaces proches du quota */}
      <UsageCards />

      {/* Sécurité du tenant : accès conditionnel, MFA invités, redirections externes, synchro AD */}
      <SecurityPosturePanel guestMfa={d.mfaStats?.guest ?? null} />

      {/* Anomalies */}
      {!d.usersLoading && (d.anomalies.length > 0 || d.totalDismissed > 0) && (
        <AnomaliesPanel
          anomalies={d.anomalies}
          totalDismissed={d.totalDismissed}
          onRestoreAll={restoreAll}
          onManage={setManageAnomaly}
          onDismiss={dismissAnomaly}
          onExport={() => exportSheet("anomalies", buildAnomalies(d.allAnomalies))}
        />
      )}

      {/* Groupes sans propriétaire */}
      {!d.usersLoading && d.activeOwnerless.length > 0 && (
        <GroupAlertPanel
          title="Groupes sans propriétaire"
          description="Sans propriétaire, personne ne peut gérer ces groupes (M365 / Sécurité). Cliquez sur un groupe pour lui ajouter un propriétaire."
          tone="amber"
          groups={d.activeOwnerless}
          itemTitle={() => "Ouvrir le groupe (propriétaires)"}
          onOpen={(g) => openGroupSheet(g)}
          onDismiss={(id) => dismissUser("group-no-owner", id)}
          onExport={() => exportSheet("groupes-sans-proprietaire", buildOwnerless(d.ownerlessGroups))}
        />
      )}

      {/* Groupes à propriétaire désactivé */}
      {!d.usersLoading && d.activeDisabledOwners.length > 0 && (
        <GroupAlertPanel
          title="Groupes à propriétaire désactivé"
          description="Un propriétaire désactivé ne peut plus gérer son groupe. Cliquez sur un groupe pour réattribuer la propriété."
          tone="amber"
          groups={d.activeDisabledOwners}
          limit={20}
          itemTitle={(g) => `Propriétaire(s) désactivé(s) : ${g.owners.map((o) => o.displayName).join(", ")}`}
          onOpen={(g) => openGroupSheet(g, g.mail)}
          onDismiss={(id) => dismissUser("group-disabled-owner", id)}
          onExport={() => exportSheet("proprietaires-desactives", buildDisabledOwners(d.disabledOwnerGroups))}
          footer={
            <Link
              href="/dashboard/disabled-owners"
              className="inline-block text-xs font-medium underline underline-offset-2 mt-2 hover:opacity-80"
            >
              Voir tous les groupes à propriétaire désactivé →
            </Link>
          }
        />
      )}

      {/* Groupes vides */}
      {!d.usersLoading && d.activeEmpty.length > 0 && (
        <GroupAlertPanel
          title="Groupes vides"
          description="Groupes M365 / Sécurité sans aucun membre — candidats à la suppression ou au peuplement."
          tone="primary"
          groups={d.activeEmpty}
          itemTitle={() => "Ouvrir le groupe"}
          onOpen={(g) => openGroupSheet(g)}
          onDismiss={(id) => dismissUser("group-empty", id)}
          onExport={() => exportSheet("groupes-vides", buildEmpty(d.emptyGroups))}
        />
      )}

      {/* Certificats / secrets d'applications à renouveler */}
      {!d.usersLoading && d.expiringCreds.length > 0 && (
        <ExpiringCredentialsPanel
          creds={d.expiringCreds}
          onExport={() => exportSheet("secrets-certificats", buildCreds(d.expiringCreds))}
        />
      )}

      {/* Optimisation des licences */}
      {!d.usersLoading && (d.wastedTotal > 0) && (
        <LicenseOptimizationPanel
          wastedTotal={d.wastedTotal}
          wastedFromDisabled={d.wastedFromDisabled}
          wastedFromInactive={d.wastedFromInactive}
          inactiveData={d.inactiveData}
          users={d.users}
          onOpenUser={openUserLicenses}
          onExport={() => exportSheet("utilisateurs-inactifs", buildInactiveUsers(d.inactiveUsers))}
        />
      )}

      {/* Invités inactifs */}
      {!d.usersLoading && d.inactiveGuests.length > 0 && (
        <InactiveGuestsPanel
          guests={d.inactiveGuests}
          days={d.inactiveGuestsData?.days}
          onOpenUser={openUserLicenses}
          onExport={() => exportSheet("invites-inactifs", buildInactiveGuests(d.inactiveGuests))}
        />
      )}

      {/* Licences en conflit */}
      {!d.usersLoading && d.licenseConflicts.length > 0 && (
        <LicenseConflictsPanel
          conflicts={d.licenseConflicts}
          skuName={d.skuName}
          onOpenUser={openUserLicenses}
          onExport={() => exportSheet("licences-conflit", buildLicenseConflicts(d.licenseConflicts, d.skuName))}
        />
      )}

      {/* Dialog Gérer anomalie */}
      {manageAnomaly && (
        <ManageAnomalyDialog
          anomaly={d.allAnomalies.find((a) => a.id === manageAnomaly)}
          dismissed={dismissed}
          orphanGroupMap={d.orphanGroupMap}
          onClose={() => setManageAnomaly(null)}
          onOpenUser={(u, tab) => {
            setManageAnomaly(null);
            setAnomalySheetTab(tab);
            setAnomalySheetUser(u);
          }}
          onOpenGroup={(g) => {
            setManageAnomaly(null);
            openGroupSheet(g, g.mail);
          }}
          onDismissUser={dismissUser}
          onRestoreUser={restoreUser}
        />
      )}

      {/* Grille d'analyse */}
      <AnalysisGrid
        usersLoading={d.usersLoading}
        usersCount={d.users?.length}
        accountTypeBreakdown={d.accountTypeBreakdown}
        groupsLoading={d.groupsLoading}
        groupStats={d.groupStats}
        userStats={d.userStats}
        activeByType={d.activeByType}
        disabledByType={d.disabledByType}
        guestWithLicense={d.guestWithLicense}
        onExportSynthese={() => exportSheet("synthese", buildSynthese(d.users, d.groups, d.accountTypeBreakdown))}
      />

      {/* SKU licences — cliquables */}
      <SkuGrid
        skus={d.skus}
        skusLoading={d.skusLoading}
        users={d.users}
        onExport={() => exportSheet("licences", buildLicences(d.skus))}
      />

      {/* Sheet licences depuis anomalie */}
      {anomalySheetUser && (
        <UserGroupsSheet
          user={anomalySheetUser}
          open={!!anomalySheetUser}
          onClose={() => setAnomalySheetUser(null)}
          initialTab={anomalySheetTab}
        />
      )}

      {/* Panneau du groupe possédé (depuis l'alerte propriétaire désactivé) */}
      {groupSheet && (
        <GroupMembersSheet
          group={groupSheet}
          open={!!groupSheet}
          onClose={() => setGroupSheet(null)}
        />
      )}

      {/* Audit récent */}
      <RecentAudit
        auditLogs={d.auditLogs}
        loading={d.auditLoading}
        onExport={() => exportSheet("historique", buildAudit(d.auditLogs))}
      />
    </div>
  );
}
