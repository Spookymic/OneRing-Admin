"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Play, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { apiFetch } from "@/lib/api";
import { formatDateTime, timeAgo } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { sharingStatusQuery } from "@/hooks/use-sharing";

const nf = new Intl.NumberFormat("fr-FR");

/**
 * Lancement et suivi de l'analyse des partages. L'analyse tourne côté serveur (plusieurs dizaines
 * de minutes sur un grand tenant) : on peut quitter l'écran et revenir plus tard.
 */
export function ScanPanel() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [includeOneDrive, setIncludeOneDrive] = useState(true);
  const { data, error } = useQuery(sharingStatusQuery);
  const latest = data?.latest ?? null;
  const running = latest?.status === "running";

  // Fin d'une analyse suivie à l'écran : recharger les résultats.
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !running) {
      void queryClient.invalidateQueries({ queryKey: ["sharing"] });
      if (latest?.status === "completed") toast({ title: "Analyse des partages terminée", description: `${nf.format(latest.sharesFound)} partage(s) relevé(s).` });
    }
    wasRunning.current = running;
  }, [running, latest, queryClient, toast]);

  const start = useMutation({
    mutationFn: () =>
      apiFetch("/api/sharepoint/sharing/scan", { method: "POST", body: JSON.stringify({ includeOneDrive }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: sharingStatusQuery.queryKey }),
    onError: (e: Error) => toast({ title: "Analyse impossible", description: e.message, variant: "destructive" }),
  });

  const percent = latest && latest.sitesTotal > 0 ? Math.round((latest.sitesDone / latest.sitesTotal) * 100) : 0;

  return (
    <div className="rounded-md border bg-card p-4 mb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm">
          {running && latest ? (
            <>
              <div className="font-medium">Analyse en cours — {latest.sitesDone} / {latest.sitesTotal || "?"} sites</div>
              <div className="text-xs text-foreground/50">
                Lancée {timeAgo(latest.startedAt)} par {latest.startedBy} · {nf.format(latest.itemsScanned)} éléments parcourus ·{" "}
                {nf.format(latest.sharesFound)} partages relevés. Vous pouvez quitter l&apos;écran.
              </div>
            </>
          ) : data?.completed ? (
            <>
              <div className="font-medium">Dernière analyse : {formatDateTime(data.completed.finishedAt ?? data.completed.startedAt)}</div>
              <div className="text-xs text-foreground/50">
                Par {data.completed.startedBy} · {nf.format(data.completed.sitesDone)} sites
                {data.completed.includeOneDrive ? " et OneDrive" : " (sans OneDrive)"} · {nf.format(data.completed.itemsScanned)} éléments
                {data.completed.sitesFailed > 0 ? ` · ${data.completed.sitesFailed} site(s) illisible(s)` : ""}
              </div>
            </>
          ) : (
            <div className="text-foreground/60">Aucune analyse pour l&apos;instant. Lancez-en une pour inventorier les partages.</div>
          )}
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-foreground/70">
            <input
              type="checkbox"
              checked={includeOneDrive}
              onChange={(e) => setIncludeOneDrive(e.target.checked)}
              disabled={running}
              className="h-4 w-4 accent-primary"
            />
            Inclure les OneDrive
          </label>
          <Button size="sm" onClick={() => start.mutate()} disabled={running || start.isPending}>
            {running ? <RefreshCw className="h-4 w-4 mr-1 animate-spin" /> : <Play className="h-4 w-4 mr-1" />}
            {running ? "Analyse en cours…" : "Lancer une analyse"}
          </Button>
        </div>
      </div>

      {running && (
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-foreground/5" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-primary transition-all" style={{ width: `${percent}%` }} />
        </div>
      )}
      {latest?.status === "failed" && (
        <Notice variant="error" compact className="mt-3">Dernière analyse en échec : {latest.error ?? "erreur inconnue"}</Notice>
      )}
      {error && <Notice variant="error" compact className="mt-3">{error.message}</Notice>}
    </div>
  );
}
