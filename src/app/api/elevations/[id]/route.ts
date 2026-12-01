import { z } from "zod";
import { graphRoute, guidParams } from "@/lib/api-route";
import { ApiError, graphStatus } from "@/lib/api-error";
import {
  ACTION_REQUIRES, ELEVATION_STATUS_LABELS, JUSTIFICATION_MAX, JUSTIFICATION_MIN, canApply,
  effectiveStatus, type ElevationAction,
} from "@/lib/elevations";
import { logAudit, type AuditAction } from "@/services/audit";
import { decideElevationRequest, getElevationRequest } from "@/services/graph/elevations";

const schema = z.object({
  action: z.enum(["approve", "deny", "revoke"]),
  justification: z
    .string()
    .trim()
    .min(JUSTIFICATION_MIN, "Justification obligatoire")
    .max(JUSTIFICATION_MAX, "Justification trop longue"),
});

const AUDIT: Record<ElevationAction, AuditAction> = {
  approve: "EPM_ELEVATION_APPROVE",
  deny: "EPM_ELEVATION_DENY",
  revoke: "EPM_ELEVATION_REVOKE",
};

// POST /api/elevations/{id} — approuve, refuse ou révoque une demande d'élévation.
// Une approbation est annulable (révocation) depuis le toast ou l'historique ; un refus est définitif.
export const POST = graphRoute(
  { name: "elevations/[id]", params: guidParams, body: schema, guard: "intune" },
  async ({ token, params: { id }, body: { action, justification }, actor }) => {
    const request = await getElevationRequest(token, id);
    if (!canApply(request, action)) {
      const current = ELEVATION_STATUS_LABELS[effectiveStatus(request)].toLowerCase();
      const expected = ELEVATION_STATUS_LABELS[ACTION_REQUIRES[action]].toLowerCase();
      throw new ApiError(409, `Demande ${current} : action possible uniquement sur une demande ${expected}.`);
    }
    try {
      await decideElevationRequest(token, id, action, justification);
    } catch (error) {
      if (graphStatus(error) === 403) throw new ApiError(403, "intune_forbidden");
      throw error;
    }
    const app = request.applicationDetail;
    const details = {
      requestedBy: request.requestedByUserPrincipalName,
      deviceName: request.deviceName,
      fileName: app?.fileName ?? null,
      publisherName: app?.publisherName ?? null,
      fileHash: app?.fileHash ?? null,
      requestJustification: request.requestJustification,
    };
    await logAudit({
      ...actor,
      action: AUDIT[action],
      targetId: id,
      targetName: app?.fileName ?? app?.productName ?? id,
      targetType: "ElevationRequest",
      payloadBefore: { status: request.status, ...(action === "revoke" ? details : {}) },
      payloadAfter: { ...(action === "revoke" ? {} : details), reviewerJustification: justification },
    });
    return { success: true };
  }
);
