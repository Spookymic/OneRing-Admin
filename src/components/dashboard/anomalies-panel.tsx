"use client";

import { AlertTriangle, ChevronRight, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ALERT_TONE, ExportBtn, SectionTitle, type AlertTone } from "./dashboard-frame";
import type { Severity, VisibleAnomaly } from "./use-dashboard-data";

const SEVERITY_TONE: Record<Severity, AlertTone> = { high: "red", medium: "amber", low: "primary" };

/** Cadre « Anomalies détectées » : une ligne par anomalie, triées par gravité. */
export function AnomaliesPanel({
  anomalies,
  totalDismissed,
  onRestoreAll,
  onManage,
  onDismiss,
  onExport,
}: {
  anomalies: VisibleAnomaly[];
  totalDismissed: number;
  onRestoreAll: () => void;
  onManage: (anomalyId: string) => void;
  onDismiss: (anomalyId: string) => void;
  onExport: () => void;
}) {
  return (
    <div>
      <SectionTitle icon={AlertTriangle} iconClassName="text-amber-500">
        Anomalies détectées ({anomalies.reduce((s, a) => s + a.activeUsers.length, 0)})
        {totalDismissed > 0 && (
          <button
            onClick={onRestoreAll}
            className="ml-auto text-xs font-normal text-foreground/40 hover:text-primary underline underline-offset-2"
          >
            {totalDismissed} ignoré{totalDismissed > 1 ? "s" : ""} — Réafficher tout
          </button>
        )}
        <ExportBtn onClick={onExport} />
      </SectionTitle>
      <div className="space-y-2">
        {anomalies.map((anomaly) => (
          <div
            key={anomaly.id}
            className={`rounded-lg border px-4 py-3 flex items-start gap-3 ${ALERT_TONE[SEVERITY_TONE[anomaly.severity]]}`}
          >
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium">
                {anomaly.activeUsers.length} {anomaly.label}
                {anomaly.dismissedUsers.length > 0 && (
                  <span className="ml-2 text-xs font-normal opacity-60">
                    ({anomaly.dismissedUsers.length} marqué{anomaly.dismissedUsers.length > 1 ? "s" : ""} comme normal)
                  </span>
                )}
              </p>
              <p className="text-xs mt-0.5 opacity-80">{anomaly.hint}</p>
              <p className="text-xs mt-1 truncate opacity-70">
                {anomaly.activeUsers.slice(0, 4).map((u) => u.displayName).join(", ")}
                {anomaly.activeUsers.length > 4 && ` +${anomaly.activeUsers.length - 4} autres`}
              </p>
            </div>
            <div className="flex flex-col gap-1 shrink-0">
              <Button
                size="sm"
                variant="outline"
                className="text-xs h-7"
                onClick={() => onManage(anomaly.id)}
              >
                <ChevronRight className="h-3 w-3 mr-1" />
                Gérer
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-xs h-7 opacity-60 hover:opacity-100"
                onClick={() => onDismiss(anomaly.id)}
                title="Ignorer toute cette anomalie"
              >
                <EyeOff className="h-3 w-3 mr-1" />
                Ignorer tout
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
