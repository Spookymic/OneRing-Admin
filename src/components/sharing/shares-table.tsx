"use client";

import { ExternalLink, File, Folder, KeyRound } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortableHead } from "@/components/ui/sortable-head";
import { Pagination } from "@/components/ui/pagination";
import { EmptyRow } from "@/components/ui/table-state-rows";
import { useSort } from "@/lib/use-sort";
import { usePagination } from "@/lib/use-pagination";
import { formatDate } from "@/lib/format";
import { granteeLabel, shareMethodLabel, shareRightLabel, type ClassifiedShare } from "@/lib/sharing";
import { ExternalBadge, IssueBadges } from "./share-badges";

type Col = "item" | "site" | "method" | "grantee" | "expires" | "issues";

const value = (s: ClassifiedShare, col: Col) => {
  switch (col) {
    case "item": return s.itemName.toLowerCase();
    case "site": return s.siteName.toLowerCase();
    case "method": return shareMethodLabel(s);
    case "grantee": return granteeLabel(s).toLowerCase();
    case "expires": return s.expiresAt ?? "";
    case "issues": return s.issues.length;
  }
};

/** Liste des partages : quelle ressource, comment, avec qui, jusqu'à quand. */
export function SharesTable({ shares }: { shares: ClassifiedShare[] }) {
  const { sorted, col, dir, toggle } = useSort<ClassifiedShare, Col>(shares, value);
  const pagination = usePagination(sorted, 50);

  return (
    <>
      <div className="rounded-md border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <SortableHead label="Ressource" col="item" activeCol={col} dir={dir} onToggle={toggle} />
              <SortableHead label="Site / OneDrive" col="site" activeCol={col} dir={dir} onToggle={toggle} />
              <SortableHead label="Partage" col="method" activeCol={col} dir={dir} onToggle={toggle} />
              <SortableHead label="Avec qui" col="grantee" activeCol={col} dir={dir} onToggle={toggle} />
              <SortableHead label="Expiration" col="expires" activeCol={col} dir={dir} onToggle={toggle} />
              <SortableHead label="Constats" col="issues" activeCol={col} dir={dir} onToggle={toggle} />
              <TableHead><span className="sr-only">Ouvrir</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagination.pageItems.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="max-w-xs">
                  <div className="flex items-center gap-1.5 font-medium text-sm">
                    {s.isFolder ? <Folder className="h-3.5 w-3.5 shrink-0 text-foreground/40" /> : <File className="h-3.5 w-3.5 shrink-0 text-foreground/40" />}
                    <span className="truncate" title={s.itemName}>{s.itemName}</span>
                  </div>
                  <div className="text-xs text-foreground/50 truncate" title={`${s.driveName}${s.itemPath}`}>{s.driveName}{s.itemPath}</div>
                </TableCell>
                <TableCell className="max-w-[14rem] text-sm">
                  <div className="truncate" title={s.siteUrl}>{s.siteName}</div>
                  <div className="text-xs text-foreground/50">
                    {s.isOneDrive ? `OneDrive${s.ownerName ? ` de ${s.ownerName}` : ""}` : "Site SharePoint"}
                  </div>
                </TableCell>
                <TableCell className="text-sm whitespace-nowrap">
                  <div>{shareMethodLabel(s)}</div>
                  <div className="flex items-center gap-1 text-xs text-foreground/50">
                    {shareRightLabel(s)}
                    {s.hasPassword && <span title="Protégé par mot de passe"><KeyRound className="h-3 w-3" /></span>}
                  </div>
                </TableCell>
                <TableCell className="max-w-[16rem] text-sm">
                  <div className="truncate" title={s.granteeEmail ?? undefined}>{granteeLabel(s)}</div>
                  <div className="flex flex-wrap items-center gap-1 text-xs text-foreground/50">
                    {s.granteeEmail && <span className="truncate">{s.granteeEmail}</span>}
                    <ExternalBadge reason={s.externalReason} />
                  </div>
                  {s.sharedBy && <div className="text-xs text-foreground/40">Invité par {s.sharedBy}</div>}
                </TableCell>
                <TableCell className="text-xs whitespace-nowrap">{s.expiresAt ? formatDate(s.expiresAt) : <span className="text-foreground/40">Aucune</span>}</TableCell>
                <TableCell><IssueBadges issues={s.issues} /></TableCell>
                <TableCell>
                  {s.itemUrl && (
                    <a href={s.itemUrl} target="_blank" rel="noopener noreferrer" className="text-foreground/40 hover:text-primary" title="Ouvrir dans SharePoint">
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {shares.length === 0 && <EmptyRow colSpan={7}>Aucun partage pour ce filtre.</EmptyRow>}
          </TableBody>
        </Table>
      </div>
      <Pagination
        page={pagination.page}
        pageCount={pagination.pageCount}
        pageSize={pagination.pageSize}
        totalItems={pagination.totalItems}
        onPageChange={pagination.setPage}
        onPageSizeChange={pagination.setPageSize}
      />
    </>
  );
}
