import { z } from "zod";
import { graphRoute } from "@/lib/api-route";
import { ApiError } from "@/lib/api-error";
import type { SharingStatusResponse } from "@/lib/sharing";
import { toScanInfo } from "@/lib/sharing-server";
import { getScanStatus, startSharingScan } from "@/services/sharing-scan";
import { listVerifiedDomains } from "@/services/graph/sharing";

// GET /api/sharepoint/sharing/scan — état de l'analyse en cours et de la dernière terminée.
export const GET = graphRoute(
  { name: "sharepoint/sharing/scan", guard: "sharepoint" },
  async (): Promise<SharingStatusResponse> => {
    const { latest, completed } = await getScanStatus();
    return { latest: latest ? toScanInfo(latest) : null, completed: completed ? toScanInfo(completed) : null };
  }
);

const body = z.object({ includeOneDrive: z.boolean().default(true) });

// POST /api/sharepoint/sharing/scan — lance une analyse (lecture seule, tâche de fond).
export const POST = graphRoute(
  { name: "sharepoint/sharing/scan POST", body, guard: "sharepoint" },
  async ({ token, actor, body: { includeOneDrive } }) => {
    const domains = await listVerifiedDomains(token);
    const scan = await startSharingScan({ startedBy: actor.userUpn, includeOneDrive, domains });
    if (!scan) throw new ApiError(409, "Une analyse est déjà en cours.");
    return { scan: toScanInfo(scan) };
  }
);
