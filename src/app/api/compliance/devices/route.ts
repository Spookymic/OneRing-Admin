import { graphRoute } from "@/lib/api-route";
import { toSection, type DevicesComplianceResponse } from "@/lib/compliance";
import { listCompliancePolicies, listComplianceDevices } from "@/services/graph/compliance-devices";

// GET /api/compliance/devices — conformité des postes Intune (lecture seule). Les postes
// (DeviceManagementManagedDevices) et les stratégies (DeviceManagementConfiguration.Read.All)
// sont lus indépendamment : l'une peut être indisponible sans masquer l'autre.
export const GET = graphRoute(
  {
    name: "compliance/devices",
    forbidden: {
      devices: { status: "forbidden" },
      policies: { status: "forbidden" },
    } satisfies DevicesComplianceResponse,
  },
  async ({ token }): Promise<DevicesComplianceResponse> => {
    const [devices, policies] = await Promise.all([
      toSection(() => listComplianceDevices(token)),
      toSection(() => listCompliancePolicies(token)),
    ]);
    return { devices, policies };
  }
);
