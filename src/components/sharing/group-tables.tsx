"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortableHead } from "@/components/ui/sortable-head";
import { EmptyRow } from "@/components/ui/table-state-rows";
import { useSort } from "@/lib/use-sort";
import type { RecipientRow, SiteRow } from "@/lib/sharing";
import { ExternalBadge, IssueBadges } from "./share-badges";

type RecipientCol = "name" | "domain" | "resources" | "sites" | "edit";

/** « Avec qui » : destinataires externes nominatifs et étendue de leurs accès. */
export function RecipientsTable({ rows }: { rows: RecipientRow[] }) {
  const { sorted, col, dir, toggle } = useSort<RecipientRow, RecipientCol>(rows, (r, c) =>
    c === "name" ? r.name.toLowerCase() : c === "domain" ? r.domain ?? "" : c === "resources" ? r.resources : c === "sites" ? r.sites : r.editRights
  );
  return (
    <div className="rounded-md border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <SortableHead label="Destinataire" col="name" activeCol={col} dir={dir} onToggle={toggle} />
            <SortableHead label="Domaine" col="domain" activeCol={col} dir={dir} onToggle={toggle} />
            <SortableHead label="Ressources" col="resources" activeCol={col} dir={dir} onToggle={toggle} className="text-right" />
            <SortableHead label="Sites" col="sites" activeCol={col} dir={dir} onToggle={toggle} className="text-right" />
            <SortableHead label="En modification" col="edit" activeCol={col} dir={dir} onToggle={toggle} className="text-right" />
            <TableHead>Constats</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((r) => (
            <TableRow key={r.key}>
              <TableCell className="text-sm">
                <div className="font-medium">{r.name}</div>
                <div className="flex items-center gap-1 text-xs text-foreground/50">{r.email}<ExternalBadge reason={r.reason} /></div>
              </TableCell>
              <TableCell className="text-sm">{r.domain ?? "—"}</TableCell>
              <TableCell className="text-right tabular-nums">{r.resources}</TableCell>
              <TableCell className="text-right tabular-nums">{r.sites}</TableCell>
              <TableCell className="text-right tabular-nums">{r.editRights || "—"}</TableCell>
              <TableCell><IssueBadges issues={r.issues.filter((i) => i !== "no_expiry")} /></TableCell>
            </TableRow>
          ))}
          {rows.length === 0 && <EmptyRow colSpan={6}>Aucun destinataire externe nominatif.</EmptyRow>}
        </TableBody>
      </Table>
    </div>
  );
}

type SiteCol = "name" | "shares" | "external" | "anonymous" | "orphans";

/** « Où » : sites et OneDrive exposés. */
export function SitesTable({ rows }: { rows: SiteRow[] }) {
  const { sorted, col, dir, toggle } = useSort<SiteRow, SiteCol>(rows, (r, c) =>
    c === "name" ? r.siteName.toLowerCase() : r[c]
  );
  return (
    <div className="rounded-md border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <SortableHead label="Site / OneDrive" col="name" activeCol={col} dir={dir} onToggle={toggle} />
            <SortableHead label="Partages" col="shares" activeCol={col} dir={dir} onToggle={toggle} className="text-right" />
            <SortableHead label="Externes" col="external" activeCol={col} dir={dir} onToggle={toggle} className="text-right" />
            <SortableHead label="Liens « Tout le monde »" col="anonymous" activeCol={col} dir={dir} onToggle={toggle} className="text-right" />
            <SortableHead label="Orphelins" col="orphans" activeCol={col} dir={dir} onToggle={toggle} className="text-right" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((r) => (
            <TableRow key={r.siteUrl}>
              <TableCell className="text-sm">
                <a href={r.siteUrl} target="_blank" rel="noopener noreferrer" className="font-medium hover:text-primary">{r.siteName}</a>
                <div className="text-xs text-foreground/50">{r.isOneDrive ? `OneDrive${r.ownerName ? ` de ${r.ownerName}` : ""}` : "Site SharePoint"}</div>
              </TableCell>
              <TableCell className="text-right tabular-nums">{r.shares}</TableCell>
              <TableCell className="text-right tabular-nums">{r.external || "—"}</TableCell>
              <TableCell className={`text-right tabular-nums ${r.anonymous ? "text-amber-600 font-medium" : ""}`}>{r.anonymous || "—"}</TableCell>
              <TableCell className={`text-right tabular-nums ${r.orphans ? "text-red-600 font-medium" : ""}`}>{r.orphans || "—"}</TableCell>
            </TableRow>
          ))}
          {rows.length === 0 && <EmptyRow colSpan={5}>Aucun site.</EmptyRow>}
        </TableBody>
      </Table>
    </div>
  );
}
