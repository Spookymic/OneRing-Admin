/**
 * Aperçu des rapports dans la fenêtre : mise en forme, filtre et tri des lignes d'une feuille.
 * Fonctions pures (aucune dépendance React).
 */
import type { XlsxColumn } from "@/lib/xlsx";
import { formatDateTime } from "@/lib/format";

export interface SortState {
  key: string;
  dir: "asc" | "desc";
}

/** Texte affiché pour une cellule (mêmes valeurs que l'export Excel). */
export function cellText(v: unknown): string {
  if (v == null) return "";
  if (v instanceof Date) return formatDateTime(v.toISOString());
  if (typeof v === "boolean") return v ? "Oui" : "Non";
  if (typeof v === "number") return v.toLocaleString("fr-FR");
  if (typeof v === "string") return v;
  return JSON.stringify(v);
}

type Row = Record<string, unknown>;

/** Lignes dont au moins une colonne contient tous les mots recherchés (insensible à la casse). */
export function filterRows(rows: readonly Row[], columns: readonly XlsxColumn[], search: string): Row[] {
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...rows];
  return rows.filter((row) => {
    const text = columns.map((c) => cellText(row[c.key]).toLowerCase()).join(" \u0000 ");
    return words.every((w) => text.includes(w));
  });
}

const collator = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });

function compare(a: unknown, b: unknown): number {
  const emptyA = a == null || a === "";
  const emptyB = b == null || b === "";
  if (emptyA || emptyB) return emptyA === emptyB ? 0 : emptyA ? 1 : -1; // vides en dernier
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  return collator.compare(cellText(a), cellText(b));
}

/** Tri stable par colonne ; les cellules vides restent en fin de liste quel que soit le sens. */
export function sortRows(rows: Row[], sort: SortState | null): Row[] {
  if (!sort) return rows;
  const sign = sort.dir === "asc" ? 1 : -1;
  return rows
    .map((row, i) => ({ row, i }))
    .sort((x, y) => {
      const a = x.row[sort.key];
      const b = y.row[sort.key];
      const emptyA = a == null || a === "";
      const emptyB = b == null || b === "";
      if (emptyA !== emptyB) return emptyA ? 1 : -1;
      return compare(a, b) * sign || x.i - y.i;
    })
    .map(({ row }) => row);
}
