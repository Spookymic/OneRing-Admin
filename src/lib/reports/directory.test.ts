import { describe, it, expect } from "vitest";
import { buildMembersReport, buildOwnersReport } from "./directory";
import type { M365User } from "@/services/graph/users";

function user(p: Partial<M365User>): M365User {
  return {
    id: "u", displayName: "Alice Martin", userPrincipalName: "alice@contoso.fr", mail: "alice@contoso.fr",
    jobTitle: null, department: null, accountEnabled: true, assignedLicenses: [{ skuId: "sku" }],
    userType: "Member", officeLocation: null, mobilePhone: null, businessPhones: [], createdDateTime: null,
    employeeType: null, onPremisesSyncEnabled: null, onPremisesLastSyncDateTime: null,
    ...p,
  };
}

const users = [
  user({ id: "u1" }),
  user({ id: "u2", displayName: "Bruno", userPrincipalName: "bruno@contoso.fr", mail: "b.durand@contoso.fr", accountEnabled: false }),
];

describe("buildMembersReport", () => {
  const wb = buildMembersReport(
    "distribution",
    [
      {
        id: "d1", name: "Équipe: Paris", type: "Distribution",
        members: [
          { id: "u1", displayName: "Alice Martin", mail: null, userPrincipalName: "alice@contoso.fr", kind: "Utilisateur" },
          // Retrouvé par adresse mail (id inconnu)
          { id: "zz", displayName: "Bruno", mail: "B.Durand@contoso.fr", userPrincipalName: null, kind: "Utilisateur" },
          { id: "c1", displayName: "Contact externe", mail: "ext@fabrikam.com", userPrincipalName: null, kind: "Contact" },
        ],
      },
      { id: "d2", name: "Équipe/Paris", type: "Distribution", members: [] },
    ],
    users,
  );

  it("produit une feuille consolidée puis une feuille par entité, noms uniques et nettoyés", () => {
    expect(wb.baseName).toBe("rapport-membres-dl");
    expect(wb.sheets.map((s) => s.name)).toEqual(["Consolidé", "Équipe  Paris", "Équipe Paris"]);
    expect(wb.sheets[0].columns.map((c) => c.header)).toEqual([
      "Liste de distribution", "Type", "Membre", "UPN", "Email", "Type membre", "Statut du compte",
    ]);
  });

  it("renseigne le statut des seuls membres utilisateurs", () => {
    expect(wb.sheets[0].rows.map((r) => r.statut)).toEqual(["Actif", "Désactivé", ""]);
    expect(wb.sheets[1].rows[2]).toEqual({
      membre: "Contact externe", upn: "", email: "ext@fabrikam.com", kind: "Contact", statut: "",
    });
    expect(wb.summary).toBe("2 entité(s), 3 membre(s), dont 1 compte(s) désactivé(s).");
  });

  it("adapte l'en-tête et le fichier au rapport « Membres de groupes »", () => {
    const g = buildMembersReport("groups", [], users);
    expect(g.baseName).toBe("rapport-membres-groupes");
    expect(g.sheets[0].columns[0].header).toBe("Groupe");
    expect(g.summary).toBe("0 entité(s), 0 membre(s).");
  });
});

describe("buildOwnersReport", () => {
  const wb = buildOwnersReport(
    [
      { id: "g1", name: "Projet A", type: "M365", owners: [{ id: "u2", displayName: "Bruno", mail: null }] },
      { id: "g2", name: "Projet B", type: "Sécurité", owners: [] },
    ],
    users,
  );

  it("signale les groupes sans propriétaire et ne crée pas de feuille vide", () => {
    expect(wb.sheets.map((s) => s.name)).toEqual(["Consolidé", "Projet A"]);
    expect(wb.sheets[0].rows).toEqual([
      { entite: "Projet A", type: "M365", owner: "Bruno", email: "", statut: "Désactivé" },
      { entite: "Projet B", type: "Sécurité", owner: "(aucun propriétaire)", email: "", statut: "" },
    ]);
    expect(wb.summary).toBe("2 groupe(s), dont 1 sans propriétaire et 1 dont tous les propriétaires sont désactivés.");
  });
});
