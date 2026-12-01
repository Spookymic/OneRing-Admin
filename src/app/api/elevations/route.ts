import { graphRoute } from "@/lib/api-route";
import type { ElevationsResponse } from "@/lib/elevations";
import { listElevationRequests } from "@/services/graph/elevations";

// GET /api/elevations — demandes d'élévation Intune EPM des 30 derniers jours (interrogée
// toutes les minutes par la surveillance de l'interface).
export const GET = graphRoute(
  { name: "elevations", forbidden: { supported: false, items: [] } satisfies ElevationsResponse },
  async ({ token }): Promise<ElevationsResponse> => ({
    supported: true,
    items: await listElevationRequests(token),
  })
);
