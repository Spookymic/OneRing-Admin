import { describe, it, expect } from "vitest";
import { buildAdminsReport } from "./admins";
import {
  GLOBAL_ADMIN_TEMPLATE_ID,
  type AdminAssignment, type AdminReportResponse, type MfaReportResponse, type MfaUserRow,
} from "@/lib/identity-reports";

const READER = "f2ef992c-3afb-46b9-b7cf-a126ee74c451";

function assignment(p: Partial<AdminAssignment>): AdminAssignment {
  return {
    principalId: "u1", principalType: "user", displayName: "Alice", userPrincipalName: "alice@contoso.fr",
    accountEnabled: true, roleName: "Lecteur général", roleTemplateId: READER,
    kind: "active", viaGroup: null,
    ...p,
  };
}

const mfaRow = (id: string, mfaRegistered: boolean): MfaUserRow => ({
  id, displayName: id, userPrincipalName: `${id}@contoso.fr`, userType: "Member", accountEnabled: true,
  mfaRegistered, mfaCapable: null, passwordlessCapable: null, methods: [], defaultMethod: null, lastUpdated: null,
});

const admins: AdminReportResponse = {
  eligibleSupported: false,
  generatedAt: "2026-03-01T10:00:00",
  assignments: [
    assignment({ principalId: "u2", displayName: "Bruno", userPrincipalName: "bruno@contoso.fr" }),
    assignment({ roleName: "Administrateur général", roleTemplateId: GLOBAL_ADMIN_TEMPLATE_ID }),
    assignment({ kind: "eligible", viaGroup: "Admins Helpdesk" }),
    assignment({ principalId: "u3", displayName: "Chloé", userPrincipalName: "chloe@contoso.fr", accountEnabled: false }),
    assignment({ principalId: "sp1", principalType: "servicePrincipal", displayName: "Robot", userPrincipalName: null, accountEnabled: null }),
  ],
};

const mfa: MfaReportResponse = {
  supported: true, source: "registrationDetails", generatedAt: "2026-03-01T10:00:00",
  users: [mfaRow("u1", true), mfaRow("u2", false)],
};

describe("buildAdminsReport", () => {
  const wb = buildAdminsReport(admins, mfa);
  const sheet = (name: string) => wb.sheets.find((s) => s.name === name)!;

  it("produit les feuilles Synthèse, Par compte et Attributions", () => {
    expect(wb.baseName).toBe("rapport-administrateurs");
    expect(wb.sheets.map((s) => s.name)).toEqual(["Synthèse", "Par compte", "Attributions"]);
    expect(sheet("Par compte").columns.map((c) => c.key)).toEqual([
      "nom", "upn", "typePrincipal", "statut", "mfa", "critique", "nbRoles", "roles", "attribution", "via",
    ]);
    expect(sheet("Attributions").columns.map((c) => c.header)).toEqual([
      "Nom", "UPN", "Type", "Statut du compte", "MFA", "Rôle", "Rôle critique", "Attribution", "Via groupe",
    ]);
  });

  it("regroupe les rôles par compte, rôles critiques en tête", () => {
    const rows = sheet("Par compte").rows;
    expect(rows.map((r) => r.nom)).toEqual(["Alice", "Bruno", "Chloé", "Robot"]);
    expect(rows[0]).toEqual({
      nom: "Alice", upn: "alice@contoso.fr", typePrincipal: "Utilisateur", statut: "Actif", mfa: "Actif",
      critique: "Oui", nbRoles: 2, roles: "Administrateur général, Lecteur général",
      attribution: "Active + Éligible (PIM)", via: "Admins Helpdesk",
    });
    expect(rows[1]).toMatchObject({ mfa: "Inactif", critique: "Non" });
    expect(rows[2]).toMatchObject({ statut: "Désactivé", mfa: "Inconnu" });
    expect(rows[3]).toMatchObject({ typePrincipal: "Application", statut: "", mfa: "", upn: "" });
  });

  it("garde une ligne par attribution dans l'ordre d'origine", () => {
    const rows = sheet("Attributions").rows;
    expect(rows).toHaveLength(5);
    expect(rows[2]).toMatchObject({ nom: "Alice", role: "Lecteur général", attribution: "Éligible (PIM)", via: "Admins Helpdesk" });
  });

  it("calcule la synthèse et le résumé", () => {
    const synth = sheet("Synthèse").rows;
    expect(synth).toContainEqual({ k: "Comptes utilisateurs administrateurs", v: 3 });
    expect(synth).toContainEqual({ k: "  dont comptes activés sans MFA", v: 1 });
    expect(synth).toContainEqual({ k: "Attributions éligibles (PIM)", v: "Non lisibles (licence P2 ou permission)" });
    expect(synth).toContainEqual({ k: "Généré le", v: "01/03/2026 10:00" });
    expect(wb.summary).toBe("3 administrateur(s), dont 1 administrateur(s) général(aux), 1 sans MFA, 1 désactivé(s).");
  });

  it("laisse la colonne MFA vide si l'état MFA est indisponible", () => {
    const sansMfa = buildAdminsReport(admins, null);
    expect(sansMfa.sheets[1].rows.every((r) => r.mfa === "")).toBe(true);
    expect(sansMfa.sheets[0].rows).toContainEqual({ k: "  dont comptes activés sans MFA", v: "État MFA indisponible" });
    expect(sansMfa.summary).toBe("3 administrateur(s), dont 1 administrateur(s) général(aux), 1 désactivé(s).");
  });
});
