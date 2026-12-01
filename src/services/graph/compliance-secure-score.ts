import { graphFetch, graphFetchAll } from "@/lib/graph";
import type { ComparativeScore, ControlProfileInput, ControlScoreInput, ScorePoint } from "@/lib/compliance";

/**
 * Microsoft Secure Score (v1.0), permission SecurityEvents.Read.All.
 * - `/security/secureScores?$top=90` : un relevé par jour, du plus récent au plus ancien (90 jours conservés).
 * - `/security/secureScoreControlProfiles` : recommandations (catégorie, points maximum, `controlStateUpdates`).
 * https://learn.microsoft.com/graph/api/resources/securescore
 */

interface GraphSecureScore {
  createdDateTime: string;
  currentScore: number | null;
  maxScore: number | null;
  enabledServices?: string[] | null;
  averageComparativeScores?: { basis?: string | null; averageScore?: number | null }[] | null;
  controlScores?: { controlName?: string | null; score?: number | null }[] | null;
}

export interface SecureScoreData {
  history: ScorePoint[];
  averages: ComparativeScore[];
  enabledServices: string[];
  /** Scores par contrôle du dernier relevé. */
  controlScores: ControlScoreInput[];
}

export async function getSecureScores(accessToken: string): Promise<SecureScoreData> {
  const data = await graphFetch<{ value?: GraphSecureScore[] }>(accessToken, "/security/secureScores?$top=90");
  const items = (data.value ?? []).filter((s) => s.createdDateTime);
  const latest = [...items].sort((a, b) => b.createdDateTime.localeCompare(a.createdDateTime))[0];
  return {
    history: items.map((s) => ({
      createdDateTime: s.createdDateTime,
      currentScore: s.currentScore ?? 0,
      maxScore: s.maxScore ?? 0,
    })),
    averages: (latest?.averageComparativeScores ?? [])
      .filter((a): a is { basis: string; averageScore: number } => typeof a.basis === "string" && typeof a.averageScore === "number")
      .map((a) => ({ basis: a.basis, averageScore: a.averageScore })),
    enabledServices: latest?.enabledServices ?? [],
    controlScores: (latest?.controlScores ?? [])
      .filter((c): c is { controlName: string; score?: number | null } => typeof c.controlName === "string")
      .map((c) => ({ controlName: c.controlName, score: typeof c.score === "number" ? c.score : null })),
  };
}

export async function listControlProfiles(accessToken: string): Promise<ControlProfileInput[]> {
  const rows = await graphFetchAll<Partial<ControlProfileInput> & { id: string }>(
    accessToken,
    "/security/secureScoreControlProfiles"
  );
  return rows.map((p) => ({
    id: p.id,
    title: p.title ?? null,
    controlCategory: p.controlCategory ?? null,
    service: p.service ?? null,
    maxScore: typeof p.maxScore === "number" ? p.maxScore : null,
    deprecated: p.deprecated ?? null,
    actionUrl: p.actionUrl ?? null,
    rank: typeof p.rank === "number" ? p.rank : null,
    tier: p.tier ?? null,
    userImpact: p.userImpact ?? null,
    implementationCost: p.implementationCost ?? null,
    remediation: p.remediation ?? null,
    controlStateUpdates: (p.controlStateUpdates ?? []).map((u) => ({
      state: u.state ?? null,
      updatedBy: u.updatedBy ?? null,
      updatedDateTime: u.updatedDateTime ?? null,
    })),
  }));
}
