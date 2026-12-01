import { graphFetch, graphFetchAll } from "@/lib/graph";
import type {
  ComplianceDevice, CompliancePolicy, PolicyDeviceOverview, PolicySettingSummary,
} from "@/lib/compliance";
import { listIntuneDevices } from "@/services/graph/devices";

/**
 * Conformité des postes Intune (lecture seule).
 * - Postes : `/deviceManagement/managedDevices` (v1.0), DeviceManagementManagedDevices.Read(Write).All.
 * - Stratégies : `/deviceManagement/deviceCompliancePolicies` (v1.0), DeviceManagementConfiguration.Read.All.
 * - Vue d'ensemble par stratégie : `deviceStatusOverview` en **beta** (la v1.0 n'expose pas `conflictCount`).
 * - Paramètres par stratégie : `deviceSettingStateSummaries` (v1.0, `settingStateDeviceSummary`).
 * https://learn.microsoft.com/graph/api/resources/intune-deviceconfig-devicecompliancepolicy
 */

const BETA = "https://graph.microsoft.com/beta";
/** Appels simultanés par lot de stratégies (limite le throttling Intune). */
const CONCURRENCY = 5;

export async function listComplianceDevices(accessToken: string): Promise<ComplianceDevice[]> {
  const devices = await listIntuneDevices(accessToken);
  return devices.map((d) => ({
    id: d.id,
    deviceName: d.deviceName,
    operatingSystem: d.operatingSystem,
    osVersion: d.osVersion,
    complianceState: d.complianceState,
    userPrincipalName: d.userPrincipalName,
    lastSyncDateTime: d.lastSyncDateTime,
  }));
}

interface GraphPolicy {
  "@odata.type"?: string;
  id: string;
  displayName: string | null;
  description: string | null;
  lastModifiedDateTime: string | null;
}

interface GraphOverview {
  successCount?: number;
  errorCount?: number;
  failedCount?: number;
  conflictCount?: number;
  notApplicableCount?: number;
  pendingCount?: number;
  lastUpdateDateTime?: string | null;
}

type GraphSetting = Partial<Record<keyof PolicySettingSummary, string | number | null>>;

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

async function policyOverview(accessToken: string, id: string): Promise<PolicyDeviceOverview | null> {
  try {
    const o = await graphFetch<GraphOverview>(
      accessToken,
      `${BETA}/deviceManagement/deviceCompliancePolicies/${encodeURIComponent(id)}/deviceStatusOverview`
    );
    return {
      successCount: n(o.successCount),
      errorCount: n(o.errorCount),
      failedCount: n(o.failedCount),
      conflictCount: typeof o.conflictCount === "number" ? o.conflictCount : null,
      notApplicableCount: n(o.notApplicableCount),
      pendingCount: n(o.pendingCount),
      lastUpdateDateTime: o.lastUpdateDateTime ?? null,
    };
  } catch {
    return null;
  }
}

async function policySettings(accessToken: string, id: string): Promise<PolicySettingSummary[] | null> {
  try {
    const rows = await graphFetchAll<GraphSetting>(
      accessToken,
      `/deviceManagement/deviceCompliancePolicies/${encodeURIComponent(id)}/deviceSettingStateSummaries`
    );
    return rows.map((s) => ({
      settingName: typeof s.settingName === "string" ? s.settingName : "",
      instancePath: typeof s.instancePath === "string" ? s.instancePath : null,
      compliantDeviceCount: n(s.compliantDeviceCount),
      nonCompliantDeviceCount: n(s.nonCompliantDeviceCount),
      errorDeviceCount: n(s.errorDeviceCount),
      conflictDeviceCount: n(s.conflictDeviceCount),
      remediatedDeviceCount: n(s.remediatedDeviceCount),
      notApplicableDeviceCount: n(s.notApplicableDeviceCount),
      unknownDeviceCount: n(s.unknownDeviceCount),
    }));
  } catch {
    return null;
  }
}

/**
 * Stratégies de conformité avec, pour chacune, la vue d'ensemble des postes et les paramètres.
 * Une erreur sur la liste (403 sans DeviceManagementConfiguration.Read.All) est propagée ;
 * une erreur sur le détail d'une stratégie donne `null` pour ce détail seulement.
 */
export async function listCompliancePolicies(accessToken: string): Promise<CompliancePolicy[]> {
  const policies = await graphFetchAll<GraphPolicy>(
    accessToken,
    "/deviceManagement/deviceCompliancePolicies?$select=id,displayName,description,lastModifiedDateTime"
  );
  const out: CompliancePolicy[] = [];
  for (let i = 0; i < policies.length; i += CONCURRENCY) {
    const chunk = policies.slice(i, i + CONCURRENCY);
    out.push(...(await Promise.all(chunk.map(async (p) => {
      const [overview, settings] = await Promise.all([policyOverview(accessToken, p.id), policySettings(accessToken, p.id)]);
      return {
        id: p.id,
        displayName: p.displayName || p.id,
        description: p.description || null,
        odataType: p["@odata.type"] ?? null,
        lastModifiedDateTime: p.lastModifiedDateTime,
        overview,
        settings,
      };
    }))));
  }
  return out;
}
