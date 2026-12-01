import { graphFetchAll } from "@/lib/graph";
import { graphStatus } from "@/lib/api-error";
import {
  retentionDays, type RetentionLabelRow, type SensitivityLabelRow, type SensitivitySource,
} from "@/lib/compliance";

/**
 * Microsoft Purview (lecture seule).
 *
 * Étiquettes de confidentialité :
 * - v1.0 `/security/dataSecurityAndGovernance/sensitivityLabels` : toutes les étiquettes du tenant,
 *   permission déléguée **SensitivityLabel.Read** (et non InformationProtectionPolicy.Read).
 * - repli **beta** `/me/security/informationProtection/sensitivityLabels` : permission
 *   InformationProtectionPolicy.Read, limité aux étiquettes publiées pour le compte connecté.
 *   (`/security/informationProtection/sensitivityLabels` sans `/me` est réservé aux permissions d'application.)
 *
 * Étiquettes de rétention : v1.0 `/security/labels/retentionLabels`, RecordsManagement.Read.All.
 *
 * Stratégies de rétention et DLP : pas d'API Graph.
 */

const BETA = "https://graph.microsoft.com/beta";

interface GraphSensitivityLabel {
  id: string;
  name?: string | null;
  displayName?: string | null;
  description?: string | null;
  priority?: number | null;
  sensitivity?: number | null;
  isEnabled?: boolean | null;
  isActive?: boolean | null;
  hasProtection?: boolean | null;
  applicableTo?: string | null;
  contentFormats?: string[] | null;
  color?: string | null;
  sublabels?: GraphSensitivityLabel[] | null;
  parent?: GraphSensitivityLabel | null;
}

const labelName = (l: GraphSensitivityLabel) => l.displayName || l.name || l.id;

function toRow(l: GraphSensitivityLabel, parent: string | null): SensitivityLabelRow {
  return {
    id: l.id,
    name: labelName(l),
    parent,
    description: l.description || null,
    priority: typeof l.priority === "number" ? l.priority : typeof l.sensitivity === "number" ? l.sensitivity : null,
    active: l.isEnabled ?? l.isActive ?? null,
    hasProtection: l.hasProtection ?? null,
    applicableTo: l.applicableTo || (l.contentFormats?.length ? l.contentFormats.join(",") : null),
    color: l.color || null,
  };
}

/** Aplatit les étiquettes et leurs sous-étiquettes (v1.0 : `sublabels` ; beta : `parent`). */
function flatten(labels: GraphSensitivityLabel[]): SensitivityLabelRow[] {
  const out = new Map<string, SensitivityLabelRow>();
  const walk = (l: GraphSensitivityLabel, parent: string | null) => {
    out.set(l.id, toRow(l, parent ?? (l.parent ? labelName(l.parent) : null)));
    for (const s of l.sublabels ?? []) walk(s, labelName(l));
  };
  labels.forEach((l) => walk(l, null));
  return [...out.values()];
}

export async function listSensitivityLabels(
  accessToken: string
): Promise<{ source: SensitivitySource; items: SensitivityLabelRow[] }> {
  try {
    const labels = await graphFetchAll<GraphSensitivityLabel>(
      accessToken,
      "/security/dataSecurityAndGovernance/sensitivityLabels"
    );
    return { source: "tenant", items: flatten(labels) };
  } catch (error) {
    const status = graphStatus(error);
    // 400/404 : API non disponible sur ce tenant ; 401/403 : SensitivityLabel.Read non accordée.
    if (status !== 400 && status !== 401 && status !== 403 && status !== 404) throw error;
  }
  const labels = await graphFetchAll<GraphSensitivityLabel>(
    accessToken,
    `${BETA}/me/security/informationProtection/sensitivityLabels`
  );
  return { source: "user", items: flatten(labels) };
}

interface GraphRetentionLabel {
  id: string;
  displayName?: string | null;
  descriptionForAdmins?: string | null;
  descriptionForUsers?: string | null;
  isInUse?: boolean | null;
  behaviorDuringRetentionPeriod?: string | null;
  actionAfterRetentionPeriod?: string | null;
  retentionTrigger?: string | null;
  retentionDuration?: { "@odata.type"?: string; days?: number | string | null } | null;
  labelToBeApplied?: string | null;
  lastModifiedDateTime?: string | null;
}

export async function listRetentionLabels(accessToken: string): Promise<RetentionLabelRow[]> {
  const labels = await graphFetchAll<GraphRetentionLabel>(accessToken, "/security/labels/retentionLabels");
  return labels.map((l) => ({
    id: l.id,
    displayName: l.displayName || l.id,
    descriptionForAdmins: l.descriptionForAdmins || null,
    descriptionForUsers: l.descriptionForUsers || null,
    isInUse: l.isInUse ?? null,
    behaviorDuringRetentionPeriod: l.behaviorDuringRetentionPeriod ?? null,
    actionAfterRetentionPeriod: l.actionAfterRetentionPeriod ?? null,
    retentionTrigger: l.retentionTrigger ?? null,
    retentionDays: retentionDays(l.retentionDuration),
    labelToBeApplied: l.labelToBeApplied || null,
    lastModifiedDateTime: l.lastModifiedDateTime ?? null,
  }));
}
