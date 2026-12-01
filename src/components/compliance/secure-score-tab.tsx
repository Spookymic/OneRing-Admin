"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader } from "@/components/ui/loader";
import { Notice } from "@/components/ui/notice";
import { FilterChip } from "@/components/ui/filter-chip";
import { ExportButton } from "@/components/ui/export-button";
import { EmptyRow } from "@/components/ui/table-state-rows";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SectionNotice } from "@/components/compliance/section-notice";
import { secureScoreQuery } from "@/hooks/use-compliance";
import { formatDate, formatDateTime } from "@/lib/format";
import type { XlsxSheet } from "@/lib/xlsx";
import {
  CONTROL_STATUS_LABELS, comparativeLabel, controlGain, matchesControlFilter, percent, scoreDelta, sectionData,
  sortControls, sparklinePath, type ControlFilter, type ControlStatus, type ScorePoint,
} from "@/lib/compliance";

const STATUS_BADGE: Record<ControlStatus, string> = {
  done: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  thirdParty: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  partial: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  todo: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  ignored: "bg-foreground/10 text-foreground/70",
  deprecated: "bg-foreground/5 text-foreground/40",
};

const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

function Sparkline({ history }: { history: ScorePoint[] }) {
  const W = 240;
  const H = 48;
  const d = sparklinePath(history.map((p) => percent(p.currentScore, p.maxScore)), W, H);
  if (!d) return <div className="text-xs text-foreground/40">Historique insuffisant.</div>;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Évolution du Secure Score" className="text-primary">
      <path d={d} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function SecureScoreTab() {
  const { data, isLoading, error, refetch, isFetching } = useQuery(secureScoreQuery);
  const [filter, setFilter] = useState<ControlFilter>("todo");
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");

  const score = sectionData(data?.score);
  const controls = useMemo(() => {
    const c = sectionData(data?.controls);
    return c ? sortControls(c) : null;
  }, [data]);
  const latest = score?.history.at(-1) ?? null;
  const categories = useMemo(() => [...new Set((controls ?? []).map((c) => c.category))].sort((a, b) => a.localeCompare(b, "fr")), [controls]);

  const inCategory = (controls ?? []).filter((c) => category === "all" || c.category === category);
  const countFor = (f: ControlFilter) => inCategory.filter((c) => matchesControlFilter(c.status, f)).length;
  const q = search.trim().toLowerCase();
  const rows = inCategory.filter((c) =>
    matchesControlFilter(c.status, filter) && (!q || [c.title, c.service, c.id].some((v) => (v ?? "").toLowerCase().includes(q))));

  const sheets = (): XlsxSheet[] => {
    const out: XlsxSheet[] = [];
    if (score) {
      out.push({
        name: "Historique",
        columns: [
          { header: "Date", key: "date", width: 14 },
          { header: "Score", key: "score", width: 10 },
          { header: "Maximum", key: "max", width: 10 },
          { header: "%", key: "pct", width: 8 },
        ],
        rows: score.history.map((p) => ({ date: formatDate(p.createdDateTime), score: p.currentScore, max: p.maxScore, pct: percent(p.currentScore, p.maxScore) })),
      });
      out.push({
        name: "Comparaisons",
        columns: [{ header: "Référence", key: "basis", width: 36 }, { header: "Score moyen", key: "avg", width: 14 }],
        rows: score.averages.map((a) => ({ basis: comparativeLabel(a.basis), avg: a.averageScore })),
      });
    }
    if (controls) {
      out.push({
        name: "Recommandations",
        columns: [
          { header: "Recommandation", key: "title", width: 50 },
          { header: "Catégorie", key: "category", width: 14 },
          { header: "Service", key: "service", width: 16 },
          { header: "Points", key: "score", width: 9 },
          { header: "Maximum", key: "max", width: 9 },
          { header: "Gain possible", key: "gain", width: 12 },
          { header: "État", key: "status", width: 16 },
          { header: "État saisi", key: "state", width: 14 },
          { header: "Modifié par", key: "by", width: 30 },
          { header: "Impact utilisateur", key: "impact", width: 16 },
          { header: "Coût", key: "cost", width: 12 },
          { header: "Lien", key: "url", width: 50 },
        ],
        rows: controls.map((c) => ({
          title: c.title, category: c.category, service: c.service ?? "", score: c.score ?? "", max: c.maxScore,
          gain: controlGain(c), status: CONTROL_STATUS_LABELS[c.status], state: c.state ?? "",
          by: c.stateUpdatedBy ?? "", impact: c.userImpact ?? "", cost: c.implementationCost ?? "", url: c.actionUrl ?? "",
        })),
      });
    }
    return out;
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <p className="text-sm text-foreground/60">Microsoft Secure Score : score du tenant, évolution sur 90 jours et recommandations.</p>
        <div className="flex items-center gap-2">
          <ExportButton fileBase="onering-secure-score" disabled={!score && !controls} sheets={sheets} />
          <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 mr-1 ${isFetching ? "animate-spin" : ""}`} />Actualiser
          </Button>
        </div>
      </div>

      {error ? (
        <Notice variant="error">Erreur : {(error as Error).message}</Notice>
      ) : isLoading || !data ? (
        <div className="py-16"><Loader label="Lecture du Secure Score…" /></div>
      ) : (
        <>
          <SectionNotice section={data.score} label="Secure Score" permissions={["SecurityEvents.Read.All"]}
            hint="Le compte connecté doit aussi avoir un rôle de lecture sécurité (Lecteur sécurité, Lecteur général…)." />
          {score && (
            latest ? (
              <div className="grid gap-3 md:grid-cols-3 mb-6">
                <div className="rounded-md border bg-card p-4">
                  <div className="text-xs text-foreground/50">Score actuel</div>
                  <div className="text-3xl font-bold">
                    {fmt(latest.currentScore)} <span className="text-base font-normal text-foreground/50">/ {fmt(latest.maxScore)}</span>
                  </div>
                  <div className="text-sm font-medium text-primary">{percent(latest.currentScore, latest.maxScore)} %</div>
                  <div className="text-xs text-foreground/50 mt-1">Relevé du {formatDate(latest.createdDateTime)}</div>
                </div>
                <div className="rounded-md border bg-card p-4">
                  <div className="text-xs text-foreground/50 mb-1">
                    Évolution ({score.history.length} jours) :{" "}
                    <span className={scoreDelta(score.history) >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-red-600"}>
                      {scoreDelta(score.history) >= 0 ? "+" : ""}{fmt(scoreDelta(score.history))} points
                    </span>
                  </div>
                  <Sparkline history={score.history} />
                  {score.history.length > 1 && (
                    <div className="flex justify-between text-[11px] text-foreground/40 w-60">
                      <span>{formatDate(score.history[0].createdDateTime)}</span>
                      <span>{formatDate(latest.createdDateTime)}</span>
                    </div>
                  )}
                </div>
                <div className="rounded-md border bg-card p-4">
                  <div className="text-xs text-foreground/50 mb-1">Comparaisons</div>
                  {score.averages.length === 0 ? (
                    <div className="text-xs text-foreground/40">Aucune moyenne fournie.</div>
                  ) : (
                    <ul className="space-y-1 text-sm">
                      {score.averages.map((a) => {
                        const diff = latest.currentScore - a.averageScore;
                        return (
                          <li key={a.basis} className="flex justify-between gap-2">
                            <span className="text-foreground/70">{comparativeLabel(a.basis)}</span>
                            <span className="whitespace-nowrap tabular-nums">
                              {fmt(a.averageScore)}{" "}
                              <span className={diff >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-red-600"}>
                                ({diff >= 0 ? "+" : ""}{fmt(diff)})
                              </span>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            ) : (
              <Notice className="mb-4">Aucun relevé de Secure Score disponible pour ce tenant.</Notice>
            )
          )}

          <SectionNotice section={data.controls} label="Recommandations Secure Score" permissions={["SecurityEvents.Read.All"]} />
          {controls && (
            <>
              <div className="flex flex-wrap items-center gap-3 mb-2">
                <div className="flex flex-wrap gap-2">
                  <FilterChip id="todo" current={filter} onSelect={setFilter} label="À faire" count={countFor("todo")} />
                  <FilterChip id="done" current={filter} onSelect={setFilter} label="Fait" count={countFor("done")} />
                  <FilterChip id="ignored" current={filter} onSelect={setFilter} label="Risque accepté" count={countFor("ignored")} />
                  <FilterChip id="all" current={filter} onSelect={setFilter} label="Toutes" count={inCategory.length} />
                </div>
                <Input placeholder="Recommandation, service..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
              </div>
              <div className="flex flex-wrap gap-2 mb-3">
                <FilterChip id="all" current={category} onSelect={setCategory} label="Toutes catégories" />
                {categories.map((c) => <FilterChip key={c} id={c} current={category} onSelect={setCategory} label={c} />)}
              </div>
              <div className="rounded-md border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Recommandation</TableHead>
                      <TableHead>Catégorie</TableHead>
                      <TableHead className="text-right">Points</TableHead>
                      <TableHead>État</TableHead>
                      <TableHead><span className="sr-only">Lien</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="max-w-xl">
                          <div className="font-medium">{c.title}</div>
                          <div className="text-xs text-foreground/50">
                            {[c.service, c.userImpact && `impact utilisateur : ${c.userImpact}`, c.implementationCost && `coût : ${c.implementationCost}`]
                              .filter(Boolean).join(" · ")}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm">{c.category}</TableCell>
                        <TableCell className="text-right tabular-nums whitespace-nowrap">
                          {c.score == null ? "—" : fmt(c.score)} / {fmt(c.maxScore)}
                        </TableCell>
                        <TableCell>
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${STATUS_BADGE[c.status]}`}
                            title={c.stateUpdatedDateTime ? `État « ${c.state} » saisi ${c.stateUpdatedBy ? `par ${c.stateUpdatedBy} ` : ""}le ${formatDateTime(c.stateUpdatedDateTime)}` : undefined}
                          >
                            {CONTROL_STATUS_LABELS[c.status]}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          {c.actionUrl && (
                            <a href={c.actionUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline whitespace-nowrap">
                              Ouvrir<ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                    {rows.length === 0 && <EmptyRow colSpan={5}>Aucune recommandation.</EmptyRow>}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
