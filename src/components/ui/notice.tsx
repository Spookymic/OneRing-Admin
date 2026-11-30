import { cn } from "@/lib/utils";

const VARIANTS = {
  warning: "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300",
  error: "bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300",
} as const;

interface NoticeProps {
  variant?: keyof typeof VARIANTS;
  /** Format réduit (texte xs) pour les bandeaux dans une boîte de dialogue ou un panneau. */
  compact?: boolean;
  className?: string;
  children: React.ReactNode;
}

/** Bandeau d'avertissement (droits manquants, donnée indisponible) ou d'erreur. */
export function Notice({ variant = "warning", compact = false, className, children }: NoticeProps) {
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn("rounded-md border", compact ? "p-3 text-xs" : "p-4 text-sm", VARIANTS[variant], className)}
    >
      {children}
    </div>
  );
}
