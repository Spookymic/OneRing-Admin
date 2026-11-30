import { z } from "zod";
import { graphRoute } from "@/lib/api-route";
import { ApiError, errorMessage } from "@/lib/api-error";
import { deleteEntraDevice, deleteIntuneDevice, deleteAutopilotDevice } from "@/services/graph/devices";
import { logAudit } from "@/services/audit";

const schema = z.object({
  name: z.string().min(1).max(256),
  entraId: z.string().optional(),
  intuneId: z.string().optional(),
  autopilotId: z.string().optional(),
});

interface Result {
  source: "entra" | "intune" | "autopilot";
  ok: boolean;
  error?: string;
}

// POST /api/devices/delete — supprime une machine dans toutes les sources fournies (irréversible)
export const POST = graphRoute(
  { name: "devices/delete POST", body: schema, invalidMessage: "Requête invalide" },
  async ({ token, body: { name, entraId, intuneId, autopilotId }, actor }) => {
    if (!entraId && !intuneId && !autopilotId) {
      throw new ApiError(400, "Aucune source à supprimer");
    }

    const results: Result[] = [];

    const run = async (source: Result["source"], id: string | undefined, fn: (t: string, i: string) => Promise<void>) => {
      if (!id) return;
      try {
        await fn(token, id);
        results.push({ source, ok: true });
      } catch (e) {
        results.push({ source, ok: false, error: errorMessage(e)});
      }
    };

    await run("intune", intuneId, deleteIntuneDevice);
    await run("autopilot", autopilotId, deleteAutopilotDevice);
    await run("entra", entraId, deleteEntraDevice);

    const deleted = results.filter((r) => r.ok).map((r) => r.source);
    const failed = results.filter((r) => !r.ok);

    // Journalisation (opération irréversible — pas de rollback)
    await logAudit({
      ...actor,
      action: "DEVICE_DELETE",
      targetId: entraId || intuneId || autopilotId || name,
      targetName: name,
      targetType: "Device",
      payloadBefore: { sources: results.map((r) => r.source) },
      payloadAfter: { deleted, failed: failed.map((f) => ({ source: f.source, error: f.error })) },
    });

    return { success: failed.length === 0, results };
  }
);
