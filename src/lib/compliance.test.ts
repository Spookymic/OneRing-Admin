import { describe, expect, it } from "vitest";
import {
  buildControlRows, complianceBucket, complianceByOs, controlStatus, failedSettings, formatRetention,
  matchesControlFilter, nonCompliantDevices, policyPlatform, retentionDays, scoreDelta, scoreHistory,
  sortControls, sortPolicies, sortSensitivityLabels, sparklinePath, staleDevices, toSection,
  type ComplianceDevice, type CompliancePolicy, type ControlProfileInput,
} from "./compliance";

const NOW = new Date("2026-11-30T12:00:00Z").getTime();

const dev = (id: string, state: string | null, os: string | null = "Windows", sync: string | null = "2026-11-29T00:00:00Z"): ComplianceDevice => ({
  id, deviceName: `PC-${id}`, operatingSystem: os, osVersion: null, complianceState: state, userPrincipalName: null, lastSyncDateTime: sync,
});

describe("complianceBucket", () => {
  it("regroupe les états Intune", () => {
    expect(complianceBucket("compliant")).toBe("compliant");
    expect(complianceBucket("noncompliant")).toBe("noncompliant");
    expect(complianceBucket("conflict")).toBe("noncompliant");
    expect(complianceBucket("error")).toBe("noncompliant");
    expect(complianceBucket("inGracePeriod")).toBe("grace");
    expect(complianceBucket("configManager")).toBe("unknown");
    expect(complianceBucket(null)).toBe("unknown");
  });
});

describe("complianceByOs", () => {
  it("compte par OS, OS les plus présents d'abord", () => {
    const { total, byOs } = complianceByOs([
      dev("1", "compliant"), dev("2", "noncompliant"), dev("3", "inGracePeriod", "iOS"), dev("4", "unknown", null), dev("5", "compliant"),
    ]);
    expect(total).toEqual({ compliant: 2, noncompliant: 1, grace: 1, unknown: 1, total: 5 });
    expect(byOs[0]).toEqual({ os: "Windows", counts: { compliant: 2, noncompliant: 1, grace: 0, unknown: 0, total: 3 } });
    expect(byOs.map((o) => o.os)).toEqual(["Windows", "Inconnu", "iOS"]);
  });
});

describe("listes de postes", () => {
  it("non conformes avant période de grâce", () => {
    const rows = nonCompliantDevices([dev("b", "inGracePeriod"), dev("a", "compliant"), dev("c", "error")]);
    expect(rows.map((d) => d.id)).toEqual(["c", "b"]);
  });

  it("postes sans synchro depuis 30 jours, jamais synchronisés en tête", () => {
    const rows = staleDevices([
      dev("recent", "compliant", "Windows", "2026-11-20T00:00:00Z"),
      dev("old", "compliant", "Windows", "2026-09-01T00:00:00Z"),
      dev("never", "compliant", "Windows", "0001-01-01T00:00:00Z"),
      dev("null", "compliant", "Windows", null),
    ], NOW);
    expect(rows.map((d) => d.id)).toEqual(["never", "null", "old"]);
  });
});

describe("stratégies", () => {
  const policy = (id: string, failed: number, settings: CompliancePolicy["settings"] = null): CompliancePolicy => ({
    id, displayName: id, description: null, odataType: "#microsoft.graph.windows10CompliancePolicy", lastModifiedDateTime: null,
    overview: { successCount: 1, errorCount: 0, failedCount: failed, conflictCount: null, notApplicableCount: 0, pendingCount: 0, lastUpdateDateTime: null },
    settings,
  });
  const setting = (name: string, nc: number) => ({
    settingName: name, instancePath: null, compliantDeviceCount: 0, nonCompliantDeviceCount: nc, errorDeviceCount: 0,
    conflictDeviceCount: 0, remediatedDeviceCount: 0, notApplicableDeviceCount: 0, unknownDeviceCount: 0,
  });

  it("plateforme depuis @odata.type", () => {
    expect(policyPlatform("#microsoft.graph.windows10CompliancePolicy")).toBe("Windows 10/11");
    expect(policyPlatform("#microsoft.graph.fooCompliancePolicy")).toBe("foo");
    expect(policyPlatform(null)).toBe("—");
  });

  it("tri par postes en échec", () => {
    expect(sortPolicies([policy("a", 0), policy("b", 3)]).map((p) => p.id)).toEqual(["b", "a"]);
  });

  it("paramètres en échec, les plus touchés d'abord", () => {
    const rows = failedSettings([
      policy("p1", 0, [setting("Windows10CompliancePolicy.PasswordRequired", 2), setting("X.Ok", 0)]),
      policy("p2", 0, [setting("Windows10CompliancePolicy.BitLockerEnabled", 5)]),
    ]);
    expect(rows.map((r) => r.setting)).toEqual(["BitLockerEnabled", "PasswordRequired"]);
  });
});

describe("Secure Score", () => {
  const profile = (id: string, max: number, extra: Partial<ControlProfileInput> = {}): ControlProfileInput => ({
    id, title: id, controlCategory: "Identity", service: null, maxScore: max, deprecated: false, actionUrl: null, rank: null,
    tier: null, userImpact: null, implementationCost: null, remediation: null, controlStateUpdates: [], ...extra,
  });

  it("état d'un contrôle", () => {
    expect(controlStatus(true, null, 10, 10)).toBe("deprecated");
    expect(controlStatus(false, "ignored", 0, 10)).toBe("ignored");
    expect(controlStatus(false, "thirdparty", 0, 10)).toBe("thirdParty");
    expect(controlStatus(false, null, 10, 10)).toBe("done");
    expect(controlStatus(false, null, 4, 10)).toBe("partial");
    expect(controlStatus(false, null, 0, 10)).toBe("todo");
    expect(controlStatus(false, null, null, 10)).toBe("todo");
  });

  it("croise profils, scores et dernier état saisi", () => {
    const rows = buildControlRows(
      [
        profile("MFA", 10),
        profile("Legacy", 8, {
          controlStateUpdates: [
            { state: "Default", updatedBy: "a", updatedDateTime: "2026-01-01T00:00:00Z" },
            { state: "Ignored", updatedBy: "b", updatedDateTime: "2026-06-01T00:00:00Z" },
          ],
        }),
        profile("Audit", 5),
      ],
      [{ controlName: "MFA", score: 4 }, { controlName: "Audit", score: 5 }]
    );
    expect(rows.map((r) => [r.id, r.status, r.score])).toEqual([["MFA", "partial", 4], ["Legacy", "ignored", null], ["Audit", "done", 5]]);
    expect(rows[1].stateUpdatedBy).toBe("b");
    expect(sortControls(rows).map((r) => r.id)).toEqual(["Legacy", "MFA", "Audit"]);
  });

  it("filtres à faire / fait", () => {
    expect(matchesControlFilter("partial", "todo")).toBe(true);
    expect(matchesControlFilter("thirdParty", "done")).toBe(true);
    expect(matchesControlFilter("ignored", "todo")).toBe(false);
    expect(matchesControlFilter("deprecated", "all")).toBe(true);
  });

  it("historique : un point par jour, chronologique", () => {
    const h = scoreHistory([
      { createdDateTime: "2026-11-30T10:00:00Z", currentScore: 50, maxScore: 100 },
      { createdDateTime: "2026-11-29T10:00:00Z", currentScore: 40, maxScore: 100 },
      { createdDateTime: "2026-11-30T02:00:00Z", currentScore: 45, maxScore: 100 },
    ]);
    expect(h.map((p) => p.currentScore)).toEqual([40, 50]);
    expect(scoreDelta(h)).toBe(10);
  });

  it("sparkline", () => {
    expect(sparklinePath([1], 100, 20)).toBe("");
    expect(sparklinePath([0, 10], 100, 20, 0)).toBe("M0.0,20.0 L100.0,0.0");
    expect(sparklinePath([5, 5], 100, 20, 0)).toBe("M0.0,10.0 L100.0,10.0");
  });
});

describe("Purview", () => {
  it("durée de rétention", () => {
    expect(retentionDays({ "@odata.type": "#microsoft.graph.security.retentionDurationForever" })).toBeNull();
    expect(retentionDays({ "@odata.type": "microsoft.graph.security.retentionDurationInDays", days: "730" })).toBe(730);
    expect(retentionDays(null)).toBeUndefined();
    expect(formatRetention(null)).toBe("Illimitée");
    expect(formatRetention(730)).toBe("730 jours (2 ans)");
    expect(formatRetention(90)).toBe("90 jours (3 mois)");
    expect(formatRetention(1)).toBe("1 jour");
    expect(formatRetention(undefined)).toBe("—");
  });

  it("tri des étiquettes par priorité", () => {
    const base = { parent: null, description: null, active: true, hasProtection: false, applicableTo: null, color: null };
    const rows = sortSensitivityLabels([
      { ...base, id: "b", name: "B", priority: 2 }, { ...base, id: "n", name: "N", priority: null }, { ...base, id: "a", name: "A", priority: 0 },
    ]);
    expect(rows.map((r) => r.id)).toEqual(["a", "b", "n"]);
  });
});

describe("toSection", () => {
  it("403 → forbidden, autre → error", async () => {
    expect(await toSection(async () => 1)).toEqual({ status: "ok", data: 1 });
    expect((await toSection(async () => { throw new Error("[403] Forbidden"); })).status).toBe("forbidden");
    expect(await toSection(async () => { throw new Error("[500] boom"); })).toEqual({ status: "error", message: "[500] boom" });
  });
});
