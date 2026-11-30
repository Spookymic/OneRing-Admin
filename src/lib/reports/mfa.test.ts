import { describe, it, expect } from "vitest";
import { buildMfaReport } from "./mfa";
import type { M365User } from "@/services/graph/users";
import type { AdminAssignment, AdminReportResponse, MfaReportResponse, MfaUserRow } from "@/lib/identity-reports";

function user(p: Partial<M365User>): M365User {
  return {
    id: "u", displayName: "Alice Martin", userPrincipalName: "alice@contoso.fr", mail: "alice@contoso.fr",
    jobTitle: null, department: null, accountEnabled: true, assignedLicenses: [{ skuId: "sku" }],
    userType: "Member", officeLocation: null, mobilePhone: null, businessPhones: [], createdDateTime: null,
    employeeType: null, onPremisesSyncEnabled: null, onPremisesLastSyncDateTime: null,
    ...p,
  };
}

const row = (p: Partial<MfaUserRow> & Pick<MfaUserRow, "id" | "displayName">): MfaUserRow => ({
  userPrincipalName: `${p.id}@contoso.fr`, userType: "Member", accountEnabled: true,
  mfaRegistered: false, mfaCapable: null, passwordlessCapable: null, methods: [], defaultMethod: null, lastUpdated: null,
  ...p,
});

const users = [
  user({ id: "i1", displayName: "Alice" }),
  user({ id: "i2", displayName: "Bruno" }),
  user({ id: "g1", displayName: "Gaston", userType: "Guest", assignedLicenses: [] }),
];

const mfa: MfaReportResponse = {
  supported: true,
  source: "registrationDetails",
  generatedAt: "2026-03-01T10:00:00",
  users: [
    row({ id: "g1", displayName: "Gaston", userType: "Guest" }),
    row({ id: "x", displayName: "Xavier", accountEnabled: null }),
    row({ id: "i2", displayName: "Bruno" }),
    row({
      id: "i1", displayName: "Alice", mfaRegistered: true, passwordlessCapable: true,
      methods: ["microsoftAuthenticatorPush", "sms"], defaultMethod: "microsoftAuthenticatorPush",
      lastUpdated: "2026-02-15T12:00:00",
    }),
  ],
};

const adminAssignment: AdminAssignment = {
  principalId: "i2", principalType: "user", displayName: "Bruno", userPrincipalName: "i2@contoso.fr",
  accountEnabled: true, roleName: "Lecteur général", roleTemplateId: "f2ef992c-3afb-46b9-b7cf-a126ee74c451",
  kind: "active", viaGroup: null,
};
const admins: AdminReportResponse = { assignments: [adminAssignment], eligibleSupported: true, generatedAt: "2026-03-01T10:00:00" };

const patterns = { customRoomPatterns: [], customEquipmentPatterns: [] };

describe("buildMfaReport", () => {
  const wb = buildMfaReport({ mfa, users, admins, patterns });
  const sheet = (name: string) => wb.sheets.find((s) => s.name === name)!;

  it("produit les cinq feuilles dans l'ordre et le nom de fichier attendu", () => {
    expect(wb.baseName).toBe("rapport-mfa");
    expect(wb.sheets.map((s) => s.name)).toEqual([
      "Synthèse", "Internes vs invités", "Internes sans MFA", "Invités sans MFA", "Tous les comptes",
    ]);
    expect(sheet("Tous les comptes").columns.map((c) => c.header)).toEqual([
      "Nom", "UPN", "Origine", "Type de compte", "Statut du compte", "Administrateur", "MFA",
      "Méthodes enregistrées", "Méthode par défaut", "Sans mot de passe", "Mis à jour le",
    ]);
  });

  it("trie par origine, état MFA puis nom et traduit les valeurs", () => {
    const rows = sheet("Tous les comptes").rows;
    expect(rows.map((r) => r.nom)).toEqual(["Alice", "Bruno", "Xavier", "Gaston"]);
    expect(rows[0]).toMatchObject({
      origine: "Interne", type: "Utilisateur", statut: "Actif", admin: "Non", mfa: "Actif",
      methodes: "Authenticator (notification), SMS", defaut: "Authenticator (notification)",
      sansMdp: "Oui", maj: "15/02/2026",
    });
    // Compte absent de la liste des utilisateurs : type et statut issus du rapport MFA
    expect(rows[2]).toMatchObject({ type: "Member", statut: "", mfa: "Inactif", sansMdp: "" });
    expect(rows[3]).toMatchObject({ origine: "Invité", type: "Invité", admin: "Non", mfa: "Inactif" });
  });

  it("isole les comptes activés sans MFA par origine", () => {
    expect(sheet("Internes sans MFA").rows.map((r) => r.nom)).toEqual(["Bruno"]);
    expect(sheet("Invités sans MFA").rows.map((r) => r.nom)).toEqual(["Gaston"]);
  });

  it("calcule la synthèse, le comparatif et le résumé", () => {
    const synth = sheet("Synthèse").rows;
    expect(synth).toContainEqual({ k: "MFA internes (comptes utilisateurs actifs)", v: "1 / 2 (50 %)" });
    expect(synth).toContainEqual({ k: "MFA invités (invités activés)", v: "0 / 1 (0 %)" });
    expect(synth).toContainEqual({ k: "Écart internes − invités", v: "50 points" });
    expect(synth).toContainEqual({ k: "Administrateurs activés sans MFA", v: 1 });
    expect(synth).toContainEqual({ k: "Généré le", v: "01/03/2026 10:00" });
    expect(sheet("Internes vs invités").rows.at(-1)).toEqual({
      origine: "Total", perimetre: "Tous les comptes activés", total: 3, actif: 1, inactif: 2, pct: "33 %",
    });
    expect(wb.summary).toBe("MFA internes : 50 % (1/2) · invités : 0 % (0/1) — 1 administrateur(s) sans MFA.");
  });

  it("laisse la colonne Administrateur vide si les rôles sont illisibles", () => {
    const sansRoles = buildMfaReport({ mfa, users, admins: null, patterns });
    const all = sansRoles.sheets.find((s) => s.name === "Tous les comptes")!.rows;
    expect(all.every((r) => r.admin === "")).toBe(true);
    expect(sansRoles.sheets[0].rows).toContainEqual({ k: "Administrateurs activés sans MFA", v: "Rôles non lisibles" });
    expect(sansRoles.summary).toBe("MFA internes : 50 % (1/2) · invités : 0 % (0/1).");
  });
});
