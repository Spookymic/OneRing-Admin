import { describe, expect, it } from "vitest";
import {
  buildDirectoryIndex, externalReason, grantsFromPermission, granteeDomain, isOrphan, loginUpn, shareIssues,
  shareRightLabel, groupByRecipient, groupBySite, matchesShareFilter, type ShareEntry, type ShareIssue,
} from "./sharing";

const domains = new Set(["contoso.com", "contoso.onmicrosoft.com"]);

const entry = (over: Partial<ShareEntry> = {}): ShareEntry => ({
  id: "e1", siteName: "Site", siteUrl: "https://contoso.sharepoint.com/sites/a", isOneDrive: false,
  ownerId: null, ownerName: null, ownerEmail: null, driveName: "Documents", itemId: "i1", itemName: "a.docx",
  itemPath: "/a.docx", itemUrl: null, isFolder: false, permissionId: "p1", kind: "direct", linkScope: null,
  linkType: null, roles: "read", expiresAt: null, hasPassword: false, granteeKind: "user", granteeId: null,
  granteeName: "X", granteeEmail: null, granteeLogin: null, external: false, externalReason: null, sharedBy: null,
  ...over,
});

const directory = buildDirectoryIndex([
  { id: "u-active", userPrincipalName: "alice@contoso.com", mail: "alice@contoso.com", accountEnabled: true, userType: "Member" },
  { id: "u-off", userPrincipalName: "bob@contoso.com", mail: null, accountEnabled: false, userType: "Member" },
  { id: "g-1", userPrincipalName: "jo_fabrikam.com#EXT#@contoso.onmicrosoft.com", mail: "jo@fabrikam.com", accountEnabled: true, userType: "Guest" },
]);

describe("partages — détection des externes", () => {
  it("reconnaît invités Entra, externes SharePoint et domaines tiers", () => {
    expect(externalReason({ loginName: "i:0#.f|membership|jo_fabrikam.com#ext#@contoso.onmicrosoft.com" }, domains)).toBe("guest");
    expect(externalReason({ loginName: "i:0#.f|membership|urn:spo:guest#x@y.com" }, domains)).toBe("spo_guest");
    expect(externalReason({ email: "x@fabrikam.com" }, domains)).toBe("domain");
    expect(externalReason({ email: "Alice@Contoso.com" }, domains)).toBeNull();
    expect(externalReason({ email: "x@fabrikam.com" }, new Set())).toBeNull();
  });

  it("extrait l'UPN et le domaine d'origine", () => {
    expect(loginUpn("i:0#.f|membership|Alice@Contoso.com")).toBe("alice@contoso.com");
    expect(granteeDomain({ granteeEmail: null, granteeLogin: "i:0#.f|membership|jo_fabrikam.com#ext#@contoso.onmicrosoft.com" })).toBe("fabrikam.com");
    expect(granteeDomain({ granteeEmail: "a@b.fr", granteeLogin: null })).toBe("b.fr");
  });
});

describe("partages — lecture des permissions", () => {
  it("ignore héritage, groupes SharePoint et propriétaire", () => {
    expect(grantsFromPermission({ id: "1", roles: ["read"], inheritedFrom: {}, grantedToV2: { user: { id: "u" } } }, domains)).toEqual([]);
    expect(grantsFromPermission({ id: "2", roles: ["write"], grantedToV2: { siteGroup: { displayName: "Membres" } } }, domains)).toEqual([]);
    expect(grantsFromPermission({ id: "3", roles: ["owner"], grantedToV2: { user: { id: "u" } } }, domains)).toEqual([]);
  });

  it("crée une ligne par destinataire d'un lien", () => {
    const rows = grantsFromPermission({
      id: "4", roles: ["read"], link: { scope: "users", type: "view" },
      grantedToIdentitiesV2: [
        { siteUser: { displayName: "Alice", email: "alice@contoso.com", loginName: "i:0#.f|membership|alice@contoso.com" } },
        { siteUser: { displayName: "Jo", email: "jo@fabrikam.com", loginName: "i:0#.f|membership|jo_fabrikam.com#ext#@contoso.onmicrosoft.com" } },
      ],
    }, domains);
    expect(rows.map((r) => [r.granteeName, r.external, r.externalReason])).toEqual([["Alice", false, null], ["Jo", true, "guest"]]);
  });

  it("traite les liens anonymes, organisation et sans destinataire", () => {
    expect(grantsFromPermission({ id: "5", roles: ["write"], link: { scope: "anonymous", type: "edit" } }, domains)[0])
      .toMatchObject({ granteeKind: "anyone", external: true, externalReason: "anonymous" });
    expect(grantsFromPermission({ id: "6", roles: ["read"], link: { scope: "organization", type: "view" } }, domains)[0])
      .toMatchObject({ granteeKind: "organization", external: false });
    expect(grantsFromPermission({ id: "7", roles: ["read"], link: { scope: "users", type: "view" }, grantedToIdentitiesV2: [] }, domains)[0])
      .toMatchObject({ granteeKind: "none" });
  });
});

describe("partages — problèmes et orphelins", () => {
  const now = Date.parse("2026-12-01T00:00:00Z");

  it("signale lien anonyme sans expiration modifiable", () => {
    const issues = shareIssues(entry({ kind: "link", linkScope: "anonymous", linkType: "edit", roles: "write", granteeKind: "anyone", external: true, externalReason: "anonymous" }), directory, now);
    expect(issues).toEqual(["anonymous", "no_expiry", "external_edit"]);
  });

  it("signale un lien expiré", () => {
    expect(shareIssues(entry({ kind: "link", expiresAt: "2026-01-01T00:00:00Z" }), directory, now)).toContain("expired");
  });

  it("repère destinataires supprimés ou désactivés", () => {
    expect(shareIssues(entry({ granteeId: "u-gone" }), directory, now)).toEqual(["grantee_deleted"]);
    expect(shareIssues(entry({ granteeLogin: "i:0#.f|membership|bob@contoso.com" }), directory, now)).toEqual(["grantee_disabled"]);
    expect(shareIssues(entry({ granteeLogin: "i:0#.f|membership|jo_fabrikam.com#ext#@contoso.onmicrosoft.com", external: true, externalReason: "guest" }), directory, now)).toEqual([]);
    // Externe SharePoint : pas de compte Entra attendu.
    expect(shareIssues(entry({ granteeLogin: "i:0#.f|membership|urn:spo:guest#x@y.com", external: true, externalReason: "spo_guest" }), directory, now)).toEqual(["outside_directory"]);
  });

  it("repère un OneDrive dont le propriétaire est parti", () => {
    const gone = shareIssues(entry({ isOneDrive: true, ownerId: "u-gone", granteeId: "u-active" }), directory, now);
    expect(gone).toEqual(["owner_gone"]);
    expect(isOrphan(gone)).toBe(true);
    expect(shareIssues(entry({ isOneDrive: true, ownerId: "u-off", granteeId: "u-active" }), directory, now)).toEqual(["owner_disabled"]);
    expect(isOrphan(["anonymous", "no_expiry"])).toBe(false);
  });

  it("libelle le droit accordé", () => {
    expect(shareRightLabel({ roles: "read", linkType: "view" })).toBe("Lecture");
    expect(shareRightLabel({ roles: "write", linkType: null })).toBe("Modification");
    expect(shareRightLabel({ roles: "read", linkType: "blocksDownload" })).toBe("Lecture sans téléchargement");
  });
});

describe("partages — regroupements", () => {
  const share = (over: Partial<ShareEntry>, issues: ShareIssue[] = []) => ({ ...entry(over), issues, orphan: isOrphan(issues) });
  const shares = [
    share({ itemId: "a", siteUrl: "s1", external: true, externalReason: "guest", granteeEmail: "jo@fabrikam.com", granteeName: "Jo", roles: "write" }, ["grantee_disabled"]),
    share({ itemId: "b", siteUrl: "s2", external: true, externalReason: "guest", granteeEmail: "JO@fabrikam.com", granteeName: "Jo" }),
    share({ itemId: "c", siteUrl: "s2", external: true, externalReason: "anonymous", granteeKind: "anyone", linkScope: "anonymous", kind: "link" }, ["anonymous"]),
    share({ itemId: "d", siteUrl: "s1" }),
  ];

  it("regroupe par destinataire externe", () => {
    const rows = groupByRecipient(shares);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "Jo", domain: "fabrikam.com", resources: 2, sites: 2, editRights: 1, orphan: true });
  });

  it("regroupe par site et filtre", () => {
    const sites = groupBySite(shares);
    expect(sites.map((s) => [s.siteUrl, s.shares, s.external, s.anonymous, s.orphans])).toEqual([["s2", 2, 2, 1, 0], ["s1", 2, 1, 0, 1]]);
    expect(shares.filter((s) => matchesShareFilter(s, "orphans"))).toHaveLength(1);
    expect(shares.filter((s) => matchesShareFilter(s, "external"))).toHaveLength(3);
  });
});
