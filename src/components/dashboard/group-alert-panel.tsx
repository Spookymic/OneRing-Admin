"use client";

import { AlertTriangle, EyeOff } from "lucide-react";
import { GROUP_TYPE_SHORT } from "@/lib/group-kinds";
import { ALERT_TONE, ExportBtn, SectionTitle } from "./dashboard-frame";
import type { GroupRef } from "./use-dashboard-data";

/** Couleurs des pastilles de groupe selon la teinte du cadre. */
const CHIP_STYLE = {
  amber: {
    chip: "border-amber-300",
    type: "text-amber-700 dark:text-amber-300/70",
    name: "hover:text-primary",
    dismiss: "text-amber-500 hover:text-amber-800",
  },
  primary: {
    chip: "border-primary/30",
    type: "text-primary/70",
    name: "hover:text-foreground",
    dismiss: "text-primary/60 hover:text-foreground",
  },
} as const;

/**
 * Cadre d'anomalie de groupes (sans propriétaire, propriétaire désactivé, vides) : une pastille
 * par groupe, cliquable pour ouvrir le groupe, avec un bouton « Marquer comme normal ».
 */
export function GroupAlertPanel<G extends GroupRef>({
  title,
  description,
  tone,
  groups,
  limit,
  itemTitle,
  onOpen,
  onDismiss,
  onExport,
  footer,
}: {
  title: string;
  description: string;
  tone: keyof typeof CHIP_STYLE;
  /** Groupes à traiter (hors masqués) : le compteur du titre porte sur toute la liste. */
  groups: G[];
  /** Nombre maximal de pastilles affichées. */
  limit?: number;
  /** Infobulle du nom du groupe. */
  itemTitle: (group: G) => string;
  onOpen: (group: G) => void;
  onDismiss: (groupId: string) => void;
  onExport: () => void;
  footer?: React.ReactNode;
}) {
  const style = CHIP_STYLE[tone];
  const shown = limit === undefined ? groups : groups.slice(0, limit);
  return (
    <div>
      <SectionTitle icon={AlertTriangle} iconClassName="text-amber-500">
        {title} ({groups.length})
        <ExportBtn onClick={onExport} />
      </SectionTitle>
      <div className={`rounded-lg border px-4 py-3 ${ALERT_TONE[tone]}`}>
        <p className="text-xs mb-2 opacity-80">{description}</p>
        <div className="flex flex-wrap gap-1.5">
          {shown.map((g) => (
            <span
              key={g.id}
              className={`inline-flex items-center gap-1.5 rounded-full border ${style.chip} bg-card/60 pl-2.5 pr-1 py-0.5 text-xs`}
            >
              <span className={`text-[10px] font-semibold uppercase ${style.type} shrink-0`}>
                {GROUP_TYPE_SHORT[g.type] ?? g.type}
              </span>
              <button
                type="button"
                className={`max-w-[220px] truncate ${style.name} transition-colors`}
                onClick={() => onOpen(g)}
                title={itemTitle(g)}
              >
                {g.displayName}
              </button>
              <button
                type="button"
                className={`${style.dismiss} p-0.5`}
                title="Marquer comme normal"
                onClick={() => onDismiss(g.id)}
              >
                <EyeOff className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
        {footer}
      </div>
    </div>
  );
}
