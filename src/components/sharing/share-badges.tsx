import { EXTERNAL_REASON_LABELS, ORPHAN_ISSUES, SHARE_ISSUE_LABELS, type ExternalReason, type ShareIssue } from "@/lib/sharing";

const SEVERE: ReadonlySet<ShareIssue> = new Set(["anonymous", "external_edit"]);

const tone = (issue: ShareIssue) =>
  ORPHAN_ISSUES.has(issue)
    ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
    : SEVERE.has(issue)
      ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
      : "bg-foreground/5 text-foreground/60";

/** Pastilles des problèmes d'un partage (orphelins en rouge, exposition forte en orange). */
export function IssueBadges({ issues }: { issues: readonly ShareIssue[] }) {
  if (issues.length === 0) return <span className="text-xs text-foreground/30">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {issues.map((i) => (
        <span key={i} className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${tone(i)}`}>
          {SHARE_ISSUE_LABELS[i]}
        </span>
      ))}
    </div>
  );
}

/** Nature d'un destinataire externe. */
export function ExternalBadge({ reason }: { reason: ExternalReason | null }) {
  if (!reason) return null;
  return (
    <span className="inline-block rounded-full border px-1.5 py-0 text-[10px] font-medium text-foreground/60 whitespace-nowrap">
      {EXTERNAL_REASON_LABELS[reason]}
    </span>
  );
}

/** Message lisible pour les refus de /api/sharepoint/sharing*. */
export function sharingErrorMessage(message: string): string {
  if (message === "sharepoint_forbidden") {
    return "Droits insuffisants : un rôle Administrateur SharePoint ou Administrateur général est requis.";
  }
  return message;
}
