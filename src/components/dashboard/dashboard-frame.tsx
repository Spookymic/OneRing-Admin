"use client";

import { Download } from "lucide-react";

/** Teintes des cadres d'alerte du tableau de bord (rouge = grave, ambre = moyen, primaire = faible). */
export const ALERT_TONE = {
  red: "bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300",
  amber: "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300",
  primary: "bg-primary/5 border-primary/20 text-primary",
} as const;

export type AlertTone = keyof typeof ALERT_TONE;

/** Bouton d'export Excel discret, placé dans l'en-tête de chaque cadre. */
export function ExportBtn({ onClick, title = "Exporter ce cadre en Excel" }: { onClick: () => void; title?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className="ml-auto shrink-0 text-foreground/40 hover:text-primary transition-colors p-1 no-print"
    >
      <Download className="h-3.5 w-3.5" />
    </button>
  );
}

/** Titre d'un cadre d'alerte : icône colorée, libellé, puis actions éventuelles (export…). */
export function SectionTitle({
  icon: Icon,
  iconClassName,
  children,
}: {
  icon: React.ElementType;
  /** Couleur de l'icône (ex. text-amber-500). */
  iconClassName: string;
  children: React.ReactNode;
}) {
  return (
    <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
      <Icon className={`h-4 w-4 ${iconClassName}`} />
      {children}
    </h3>
  );
}

/** Ligne cliquable « nom + UPN · détail » des cadres listant des comptes. */
export function UserRowButton({
  displayName,
  userPrincipalName,
  detail,
  detailClassName = "shrink-0 opacity-70",
  onClick,
}: {
  displayName: string;
  userPrincipalName: string;
  detail: React.ReactNode;
  detailClassName?: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center justify-between w-full text-left rounded px-2 py-1 hover:bg-card/50 text-xs gap-2"
    >
      <span className="truncate">
        <span className="font-medium">{displayName}</span>{" "}
        <span className="opacity-60">{userPrincipalName}</span>
      </span>
      <span className={detailClassName}>{detail}</span>
    </button>
  );
}
