import { describe, expect, it } from "vitest";
import { cellText, filterRows, sortRows } from "./preview";

const columns = [
  { header: "Nom", key: "nom" },
  { header: "Nb", key: "nb" },
];
const rows = [
  { nom: "Émilie Martin", nb: 10 },
  { nom: "alain Durand", nb: 2 },
  { nom: "", nb: 5 },
  { nom: "Bruno", nb: null },
];

describe("aperçu des rapports", () => {
  it("met en forme les cellules", () => {
    expect(cellText(null)).toBe("");
    expect(cellText(true)).toBe("Oui");
    expect(cellText("x")).toBe("x");
    expect(cellText(1234)).toBe((1234).toLocaleString("fr-FR"));
  });

  it("filtre sur tous les mots, toutes colonnes confondues", () => {
    expect(filterRows(rows, columns, "martin").map((r) => r.nom)).toEqual(["Émilie Martin"]);
    expect(filterRows(rows, columns, "alain 2").map((r) => r.nom)).toEqual(["alain Durand"]);
    expect(filterRows(rows, columns, "  ")).toHaveLength(4);
  });

  it("trie (texte localisé, nombres) avec les vides en dernier", () => {
    expect(sortRows([...rows], { key: "nom", dir: "asc" }).map((r) => r.nom)).toEqual(["alain Durand", "Bruno", "Émilie Martin", ""]);
    expect(sortRows([...rows], { key: "nom", dir: "desc" }).map((r) => r.nom)).toEqual(["Émilie Martin", "Bruno", "alain Durand", ""]);
    expect(sortRows([...rows], { key: "nb", dir: "desc" }).map((r) => r.nb)).toEqual([10, 5, 2, null]);
    expect(sortRows(rows, null)).toBe(rows);
  });
});
