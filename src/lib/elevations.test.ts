import { describe, expect, it } from "vitest";
import { canApply, effectiveStatus, pendingRequests, unseenPending, type ElevationRequest } from "./elevations";

const NOW = new Date("2026-11-30T12:00:00Z").getTime();

const req = (id: string, status: ElevationRequest["status"], expiry: string | null = "2026-12-01T00:00:00Z"): ElevationRequest => ({
  id,
  requestedByUserId: null,
  requestedByUserPrincipalName: "u@contoso.com",
  requestedOnDeviceId: null,
  deviceName: "PC-1",
  requestCreatedDateTime: "2026-11-30T10:00:00Z",
  requestLastModifiedDateTime: null,
  requestExpiryDateTime: expiry,
  requestJustification: null,
  applicationDetail: null,
  status,
  reviewCompletedByUserPrincipalName: null,
  reviewCompletedDateTime: null,
  reviewerJustification: null,
});

describe("elevations", () => {
  it("considère expirée une demande en attente dont l'échéance est passée", () => {
    expect(effectiveStatus(req("a", "pending", "2026-11-30T11:00:00Z"), NOW)).toBe("expired");
    expect(effectiveStatus(req("b", "pending"), NOW)).toBe("pending");
    expect(effectiveStatus(req("c", "pending", null), NOW)).toBe("pending");
    expect(effectiveStatus(req("d", "approved", "2026-11-30T11:00:00Z"), NOW)).toBe("approved");
  });

  it("autorise approuver/refuser en attente et révoquer une approbation", () => {
    expect(canApply(req("a", "pending"), "approve", NOW)).toBe(true);
    expect(canApply(req("a", "pending"), "deny", NOW)).toBe(true);
    expect(canApply(req("a", "pending"), "revoke", NOW)).toBe(false);
    expect(canApply(req("b", "approved"), "revoke", NOW)).toBe(true);
    expect(canApply(req("b", "approved"), "approve", NOW)).toBe(false);
    expect(canApply(req("c", "pending", "2026-11-29T00:00:00Z"), "approve", NOW)).toBe(false);
  });

  it("ne signale que les demandes en attente non vues", () => {
    const items = [req("a", "pending"), req("b", "pending"), req("c", "denied"), req("d", "pending", "2026-11-01T00:00:00Z")];
    expect(pendingRequests(items, NOW).map((r) => r.id)).toEqual(["a", "b"]);
    expect(unseenPending(items, new Set(["a"]), NOW).map((r) => r.id)).toEqual(["b"]);
  });
});
