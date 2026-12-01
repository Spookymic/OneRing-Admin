"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, FileSpreadsheet, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ReportWorkbook } from "@/lib/reports/common";
import { cellText, filterRows, sortRows, type SortState } from "@/lib/reports/preview";

const PAGE = 200;

interface Props {
  workbook: ReportWorkbook;
  onDownload: () => void;
  onClose: () => void;
  downloading?: boolean;
}

/**
 * Aperçu d'un rapport dans la fenêtre : une vue par feuille du classeur, avec recherche, tri par
 * colonne et affichage progressif. Les données sont exactement celles de l'export Excel.
 */
export function ReportPreview({ workbook, onDownload, onClose, downloading }: Props) {
  const [sheetIndex, setSheetIndex] = useState(0);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortState | null>(null);
  const [limit, setLimit] = useState(PAGE);

  const sheet = workbook.sheets[Math.min(sheetIndex, workbook.sheets.length - 1)];
  const rows = useMemo(
    () => sortRows(filterRows(sheet.rows, sheet.columns, search), sort),
    [sheet, search, sort]
  );

  function selectSheet(i: number) {
    setSheetIndex(i);
    setSort(null);
    setLimit(PAGE);
  }

  function toggleSort(key: string) {
    setSort((s) => (s?.key !== key ? { key, dir: "asc" } : s.dir === "asc" ? { key, dir: "desc" } : null));
  }

  return (
    <div className="rounded-lg border bg-card mt-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <div className="min-w-0">
          <h3 className="font-medium text-sm">Aperçu du rapport</h3>
          <p className="text-xs text-foreground/50">{workbook.summary}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={onDownload} disabled={downloading}>
            <FileSpreadsheet className="h-4 w-4 mr-1" />Télécharger l&apos;Excel
          </Button>
          <Button size="sm" variant="ghost" onClick={onClose} aria-label="Fermer l'aperçu">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {workbook.sheets.length > 1 && (
        <div className="flex gap-1 overflow-x-auto border-b px-4 pt-2" role="tablist">
          {workbook.sheets.map((s, i) => (
            <button
              key={s.name + i}
              type="button"
              role="tab"
              aria-selected={i === sheetIndex}
              onClick={() => selectSheet(i)}
              className={`whitespace-nowrap rounded-t-md border-b-2 px-3 py-1.5 text-xs font-medium transition-colors ${
                i === sheetIndex ? "border-primary text-primary" : "border-transparent text-foreground/60 hover:text-foreground"
              }`}
            >
              {s.name} <span className="text-foreground/40">({s.rows.length})</span>
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 p-4 pb-2">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-foreground/30" />
          <Input
            placeholder="Filtrer les lignes…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setLimit(PAGE); }}
            className="pl-8"
          />
        </div>
        <span className="text-xs text-foreground/50">
          {rows.length} ligne(s){search ? ` sur ${sheet.rows.length}` : ""}
        </span>
      </div>

      <div className="max-h-[60vh] overflow-auto px-4 pb-4">
        <table className="w-full text-sm border-collapse">
          <thead className="sticky top-0 z-10 bg-card">
            <tr>
              {sheet.columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className="border-b p-2 text-left text-xs font-medium text-foreground/60 whitespace-nowrap"
                  aria-sort={sort?.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                >
                  <button type="button" onClick={() => toggleSort(c.key)} className="inline-flex items-center gap-1 hover:text-foreground">
                    {c.header}
                    {sort?.key === c.key && (sort.dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((row, i) => (
              <tr key={i} className="hover:bg-foreground/5">
                {sheet.columns.map((c) => {
                  const v = row[c.key];
                  return (
                    <td
                      key={c.key}
                      className={`border-b p-2 align-top ${typeof v === "number" ? "text-right tabular-nums" : ""}`}
                      style={{ maxWidth: `${Math.max(8, (c.width ?? 20) * 0.6)}rem` }}
                    >
                      <span className="line-clamp-3 break-words">{cellText(v)}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={sheet.columns.length} className="p-8 text-center text-sm text-foreground/40">Aucune ligne.</td>
              </tr>
            )}
          </tbody>
        </table>
        {rows.length > limit && (
          <div className="pt-3 text-center">
            <Button size="sm" variant="outline" onClick={() => setLimit((l) => l + PAGE * 5)}>
              Afficher plus ({rows.length - limit} restante(s))
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
