"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { ALERT_TONE, ExportBtn, SectionTitle } from "./dashboard-frame";
import type { ExpiringCredential } from "./use-dashboard-data";

/** Indication d'usage : « à renouveler » ou plutôt « à supprimer » si le secret n'est plus utilisé. */
const credUsageHint = (c: ExpiringCredential) =>
  !c.usage || c.usage === "unknown"
    ? ""
    : c.usage === "recent"
      ? "encore utilisé"
      : "inutilisé : supprimer plutôt que renouveler ?";

/** Cadre « Certificats / secrets d'applications à renouveler » (8 premiers). */
export function ExpiringCredentialsPanel({ creds, onExport }: { creds: ExpiringCredential[]; onExport: () => void }) {
  return (
    <div>
      <SectionTitle icon={AlertTriangle} iconClassName="text-red-500">
        Certificats / secrets d&apos;applications à renouveler ({creds.length})
        <ExportBtn onClick={onExport} />
      </SectionTitle>
      <div className={`rounded-lg border px-4 py-3 ${ALERT_TONE.red} space-y-1`}>
        {creds.slice(0, 8).map((c, i) => (
          <div key={i} className="flex items-center justify-between text-xs gap-2">
            <span className="truncate">
              <span className="font-medium">{c.appName}</span> — {c.type === "secret" ? "secret" : "certificat"}
              {c.name ? ` « ${c.name} »` : ""}
            </span>
            <span className="shrink-0 font-medium">
              {credUsageHint(c) && <span className="font-normal opacity-70 mr-2">{credUsageHint(c)}</span>}
              {c.daysLeft < 0 ? `expiré depuis ${-c.daysLeft} j` : `dans ${c.daysLeft} j`}
            </span>
          </div>
        ))}
        <Link
          href="/dashboard/credentials"
          className="inline-block text-xs font-medium underline underline-offset-2 pt-1 hover:opacity-80"
        >
          Voir tous les secrets &amp; certificats →
        </Link>
      </div>
    </div>
  );
}
