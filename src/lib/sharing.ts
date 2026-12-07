/**
 * Partages SharePoint / OneDrive : lecture des permissions Graph d'un élément, détection des
 * destinataires externes et des partages orphelins. Fonctions pures (aucune dépendance serveur),
 * importables côté client.
 */

// ── Permissions Graph (sous-ensemble utilisé) ───────────────────────────────

interface GraphIdentity {
  id?: string;
  displayName?: string;
  email?: string;
  loginName?: string;
}

interface GraphIdentitySet {
  user?: GraphIdentity;
  siteUser?: GraphIdentity;
  group?: GraphIdentity;
  siteGroup?: GraphIdentity;
  application?: GraphIdentity;
}

export interface GraphPermission {
  id: string;
  roles?: string[];
  link?: { scope?: string; type?: string; webUrl?: string; preventsDownload?: boolean };
  expirationDateTime?: string | null;
  hasPassword?: boolean;
  inheritedFrom?: unknown;
  grantedToV2?: GraphIdentitySet | null;
  grantedToIdentitiesV2?: GraphIdentitySet[] | null;
  invitation?: { invitedBy?: GraphIdentitySet | null } | null;
}

// ── Lignes de partage (une par destinataire) ────────────────────────────────

export type GranteeKind = "anyone" | "organization" | "user" | "group" | "none";
export type ExternalReason = "anonymous" | "guest" | "spo_guest" | "domain";

/** Champs d'une ligne déduits de la permission (le reste vient du site et de l'élément). */
export interface ShareGrant {
  permissionId: string;
  kind: "link" | "direct";
  linkScope: string | null;
  linkType: string | null;
  roles: string;
  expiresAt: string | null;
  hasPassword: boolean;
  granteeKind: GranteeKind;
  granteeId: string | null;
  granteeName: string | null;
  granteeEmail: string | null;
  granteeLogin: string | null;
  external: boolean;
  externalReason: ExternalReason | null;
  sharedBy: string | null;
}

/** Ligne telle que stockée et renvoyée par l'API. */
export interface ShareEntry extends ShareGrant {
  id: string;
  siteName: string;
  siteUrl: string;
  isOneDrive: boolean;
  ownerId: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
  driveName: string;
  itemId: string;
  itemName: string;
  itemPath: string;
  itemUrl: string | null;
  isFolder: boolean;
}

const domainOf = (email: string | null | undefined) => {
  const at = email?.lastIndexOf("@") ?? -1;
  return at > 0 ? email!.slice(at + 1).toLowerCase() : null;
};

/** UPN contenu dans un loginName SharePoint (« i:0#.f|membership|upn »), en minuscules. */
export function loginUpn(loginName: string | null | undefined): string | null {
  if (!loginName) return null;
  const m = /\|membership\|(.+)$/i.exec(loginName);
  return m ? m[1].toLowerCase() : null;
}

/** Raison pour laquelle un destinataire est externe au tenant, ou null s'il est interne. */
export function externalReason(
  who: { email?: string | null; loginName?: string | null },
  domains: ReadonlySet<string>
): ExternalReason | null {
  const login = (who.loginName ?? "").toLowerCase();
  if (login.includes("#ext#")) return "guest";
  if (login.includes("urn:spo:guest") || login.includes("urn%3aspo%3aguest")) return "spo_guest";
  const domain = domainOf(who.email) ?? domainOf(loginUpn(who.loginName));
  if (domain && domains.size > 0 && !domains.has(domain)) return "domain";
  return null;
}

const nameOf = (set: GraphIdentitySet | null | undefined) => {
  const id = set?.user ?? set?.siteUser ?? set?.group ?? set?.application;
  return id?.displayName || id?.email || null;
};

function grantee(set: GraphIdentitySet, domains: ReadonlySet<string>) {
  const group = set.group;
  if (group) {
    return {
      granteeKind: "group" as const, granteeId: group.id ?? null, granteeName: group.displayName ?? null,
      granteeEmail: group.email ?? null, granteeLogin: null, externalReason: null,
    };
  }
  const user = set.user ?? set.siteUser;
  if (!user) return null;
  return {
    granteeKind: "user" as const,
    // Seul `user.id` est un identifiant Entra ; celui d'un siteUser est un numéro SharePoint.
    granteeId: set.user?.id ?? null,
    granteeName: user.displayName ?? null,
    granteeEmail: user.email ?? null,
    granteeLogin: user.loginName ?? null,
    externalReason: externalReason(user, domains),
  };
}

/**
 * Lignes d'une permission d'élément : une par destinataire. Ignore les permissions héritées, les
 * groupes SharePoint du site (structure normale du site, pas un partage) et le rôle propriétaire.
 */
export function grantsFromPermission(p: GraphPermission, domains: ReadonlySet<string>): ShareGrant[] {
  if (p.inheritedFrom) return [];
  const roles = p.roles ?? [];
  if (!p.link && roles.includes("owner")) return [];
  const base = {
    permissionId: p.id,
    kind: p.link ? ("link" as const) : ("direct" as const),
    linkScope: p.link?.scope ?? null,
    linkType: p.link?.type ?? null,
    roles: roles.join(","),
    expiresAt: p.expirationDateTime ?? null,
    hasPassword: p.hasPassword ?? false,
    sharedBy: nameOf(p.invitation?.invitedBy),
  };

  if (p.link?.scope === "anonymous") {
    return [{ ...base, granteeKind: "anyone", granteeId: null, granteeName: null, granteeEmail: null, granteeLogin: null, external: true, externalReason: "anonymous" }];
  }
  if (p.link?.scope === "organization") {
    return [{ ...base, granteeKind: "organization", granteeId: null, granteeName: null, granteeEmail: null, granteeLogin: null, external: false, externalReason: null }];
  }

  const sets = p.link ? (p.grantedToIdentitiesV2 ?? []) : [p.grantedToV2 ?? {}];
  const out: ShareGrant[] = [];
  for (const set of sets) {
    if (!set || set.siteGroup) continue;
    const g = grantee(set, domains);
    if (g) out.push({ ...base, ...g, external: g.externalReason !== null });
  }
  // Lien « personnes spécifiques » sans destinataire connu : on le garde (lien inutilisé).
  if (out.length === 0 && p.link) {
    out.push({ ...base, granteeKind: "none", granteeId: null, granteeName: null, granteeEmail: null, granteeLogin: null, external: false, externalReason: null });
  }
  return out;
}

// ── Classement (problèmes, orphelins) ───────────────────────────────────────

export type ShareIssue =
  | "anonymous"
  | "no_expiry"
  | "expired"
  | "external_edit"
  | "grantee_deleted"
  | "grantee_disabled"
  | "owner_gone"
  | "owner_disabled"
  | "outside_directory"
  | "unused_link";

/** Problèmes qui rendent le partage orphelin (personne ne devrait plus en bénéficier ou le gérer). */
export const ORPHAN_ISSUES: ReadonlySet<ShareIssue> = new Set(["grantee_deleted", "grantee_disabled", "owner_gone", "owner_disabled"]);

export const SHARE_ISSUE_LABELS: Record<ShareIssue, string> = {
  anonymous: "Lien « Tout le monde »",
  no_expiry: "Sans expiration",
  expired: "Lien expiré",
  external_edit: "Modification par un externe",
  grantee_deleted: "Destinataire supprimé",
  grantee_disabled: "Destinataire désactivé",
  owner_gone: "Propriétaire supprimé",
  owner_disabled: "Propriétaire désactivé",
  outside_directory: "Externe hors Entra",
  unused_link: "Lien sans destinataire",
};

export interface DirectoryAccount {
  id: string;
  userPrincipalName: string;
  mail: string | null;
  accountEnabled: boolean;
  userType: string | null;
}

export interface DirectoryIndex {
  find(who: { id?: string | null; login?: string | null; email?: string | null }): DirectoryAccount | null;
}

export function buildDirectoryIndex(accounts: readonly DirectoryAccount[]): DirectoryIndex {
  const byId = new Map<string, DirectoryAccount>();
  const byName = new Map<string, DirectoryAccount>();
  for (const a of accounts) {
    byId.set(a.id.toLowerCase(), a);
    byName.set(a.userPrincipalName.toLowerCase(), a);
    if (a.mail) byName.set(a.mail.toLowerCase(), a);
  }
  return {
    find({ id, login, email }) {
      return (
        (id && byId.get(id.toLowerCase())) ||
        (loginUpn(login) && byName.get(loginUpn(login)!)) ||
        (email && byName.get(email.toLowerCase())) ||
        null
      );
    },
  };
}

const WRITE_ROLES = /write|edit|owner|sp\.full control/i;

/** Problèmes d'un partage, au regard de l'annuaire actuel. */
export function shareIssues(e: ShareEntry, directory: DirectoryIndex, now = Date.now()): ShareIssue[] {
  const issues: ShareIssue[] = [];
  if (e.linkScope === "anonymous") issues.push("anonymous");
  if (e.expiresAt && Date.parse(e.expiresAt) < now) issues.push("expired");
  else if (!e.expiresAt && e.kind === "link" && e.external) issues.push("no_expiry");
  if (e.external && (WRITE_ROLES.test(e.roles) || e.linkType === "edit")) issues.push("external_edit");
  if (e.granteeKind === "none") issues.push("unused_link");

  if (e.granteeKind === "user") {
    if (e.externalReason === "spo_guest") {
      issues.push("outside_directory");
    } else {
      // Compte attendu dans Entra : identifiant Entra connu, ou loginName d'un compte d'annuaire.
      const expected = Boolean(e.granteeId || loginUpn(e.granteeLogin));
      const account = directory.find({ id: e.granteeId, login: e.granteeLogin, email: e.granteeEmail });
      if (!account && expected) issues.push("grantee_deleted");
      else if (account && !account.accountEnabled) issues.push("grantee_disabled");
    }
  }

  if (e.isOneDrive && (e.ownerId || e.ownerEmail)) {
    const owner = directory.find({ id: e.ownerId, email: e.ownerEmail });
    if (!owner) issues.push("owner_gone");
    else if (!owner.accountEnabled) issues.push("owner_disabled");
  }
  return issues;
}

export const isOrphan = (issues: readonly ShareIssue[]) => issues.some((i) => ORPHAN_ISSUES.has(i));

// ── Libellés ────────────────────────────────────────────────────────────────

export const LINK_SCOPE_LABELS: Record<string, string> = {
  anonymous: "Lien « Tout le monde »",
  organization: "Lien « Organisation »",
  users: "Lien « Personnes spécifiques »",
  existingAccess: "Lien « Accès existant »",
};

export const EXTERNAL_REASON_LABELS: Record<ExternalReason, string> = {
  anonymous: "Anonyme",
  guest: "Invité Entra",
  spo_guest: "Externe SharePoint",
  domain: "Domaine externe",
};

/** Comment la ressource est partagée (type de lien ou accès direct). */
export function shareMethodLabel(e: Pick<ShareEntry, "kind" | "linkScope">): string {
  if (e.kind === "direct") return "Accès direct";
  return LINK_SCOPE_LABELS[e.linkScope ?? ""] ?? "Lien";
}

/** Droit accordé, en clair. */
export function shareRightLabel(e: Pick<ShareEntry, "roles" | "linkType">): string {
  if (e.linkType === "blocksDownload") return "Lecture sans téléchargement";
  if (e.linkType === "review") return "Révision";
  if (e.linkType === "edit" || WRITE_ROLES.test(e.roles)) return "Modification";
  return "Lecture";
}

/** Libellé du destinataire. */
export function granteeLabel(e: Pick<ShareEntry, "granteeKind" | "granteeName" | "granteeEmail">): string {
  if (e.granteeKind === "anyone") return "Toute personne disposant du lien";
  if (e.granteeKind === "organization") return "Toute l'organisation";
  if (e.granteeKind === "none") return "Aucun destinataire";
  return e.granteeName || e.granteeEmail || "Inconnu";
}

/** Domaine du destinataire (regroupement « avec qui »). */
export function granteeDomain(e: Pick<ShareEntry, "granteeEmail" | "granteeLogin">): string | null {
  const login = e.granteeLogin ?? "";
  // Invité Entra : « prenom_contoso.com#ext#@tenant » → domaine d'origine contoso.com.
  const ext = /_([^_|]+)#ext#/i.exec(login);
  if (ext) return ext[1].toLowerCase();
  return domainOf(e.granteeEmail) ?? domainOf(loginUpn(login));
}

// ── Réponses de l'API ───────────────────────────────────────────────────────

export interface SharingScanInfo {
  id: string;
  status: "running" | "completed" | "failed";
  startedBy: string;
  includeOneDrive: boolean;
  sitesTotal: number;
  sitesDone: number;
  sitesFailed: number;
  itemsScanned: number;
  sharesFound: number;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface SharingStatusResponse {
  latest: SharingScanInfo | null;
  completed: SharingScanInfo | null;
}

export type ClassifiedShare = ShareEntry & { issues: ShareIssue[]; orphan: boolean };

export interface SharingSummary {
  total: number;
  external: number;
  anonymous: number;
  externalRecipients: number;
  externalDomains: number;
  orphans: number;
  noExpiry: number;
  sitesWithExternal: number;
}

export interface SharingResponse {
  scan: SharingScanInfo | null;
  summary: SharingSummary;
  /** Partages externes ou à problème (tous si `all=1`). */
  entries: ClassifiedShare[];
  /** Faux si l'annuaire n'a pas pu être lu (orphelins non détectés). */
  directoryChecked: boolean;
}

/** Chiffres clés sur l'ensemble des partages classés. */
export function summarize(shares: readonly ClassifiedShare[]): SharingSummary {
  const external = shares.filter((s) => s.external);
  const recipients = new Set(
    external.filter((s) => s.granteeKind === "user").map((s) => (s.granteeEmail || s.granteeLogin || s.granteeName || "").toLowerCase())
  );
  const domains = new Set(external.map((s) => granteeDomain(s)).filter((d): d is string => !!d));
  return {
    total: shares.length,
    external: external.length,
    anonymous: shares.filter((s) => s.linkScope === "anonymous").length,
    externalRecipients: recipients.size,
    externalDomains: domains.size,
    orphans: shares.filter((s) => s.orphan).length,
    noExpiry: shares.filter((s) => s.issues.includes("no_expiry")).length,
    sitesWithExternal: new Set(external.map((s) => s.siteUrl)).size,
  };
}

// ── Regroupements « avec qui » et « où » ────────────────────────────────────

export interface RecipientRow {
  key: string;
  name: string;
  email: string | null;
  domain: string | null;
  reason: ExternalReason | null;
  resources: number;
  sites: number;
  editRights: number;
  orphan: boolean;
  issues: ShareIssue[];
}

/** Destinataires externes nominatifs, du plus exposé au moins exposé. */
export function groupByRecipient(shares: readonly ClassifiedShare[]): RecipientRow[] {
  const map = new Map<string, { row: RecipientRow; items: Set<string>; sites: Set<string>; issues: Set<ShareIssue> }>();
  for (const s of shares) {
    if (!s.external || s.granteeKind !== "user") continue;
    const key = (s.granteeEmail || s.granteeLogin || s.granteeName || "?").toLowerCase();
    let g = map.get(key);
    if (!g) {
      g = {
        row: { key, name: granteeLabel(s), email: s.granteeEmail, domain: granteeDomain(s), reason: s.externalReason, resources: 0, sites: 0, editRights: 0, orphan: false, issues: [] },
        items: new Set(), sites: new Set(), issues: new Set(),
      };
      map.set(key, g);
    }
    g.items.add(s.itemId);
    g.sites.add(s.siteUrl);
    if (shareRightLabel(s) === "Modification") g.row.editRights++;
    if (s.orphan) g.row.orphan = true;
    s.issues.forEach((i) => g.issues.add(i));
  }
  return [...map.values()]
    .map(({ row, items, sites, issues }) => ({ ...row, resources: items.size, sites: sites.size, issues: [...issues] }))
    .sort((a, b) => b.resources - a.resources || a.name.localeCompare(b.name, "fr"));
}

export interface SiteRow {
  siteUrl: string;
  siteName: string;
  isOneDrive: boolean;
  ownerName: string | null;
  shares: number;
  external: number;
  anonymous: number;
  orphans: number;
}

/** Sites et OneDrive ayant des partages, du plus exposé au moins exposé. */
export function groupBySite(shares: readonly ClassifiedShare[]): SiteRow[] {
  const map = new Map<string, SiteRow>();
  for (const s of shares) {
    let row = map.get(s.siteUrl);
    if (!row) {
      row = { siteUrl: s.siteUrl, siteName: s.siteName, isOneDrive: s.isOneDrive, ownerName: s.ownerName, shares: 0, external: 0, anonymous: 0, orphans: 0 };
      map.set(s.siteUrl, row);
    }
    row.shares++;
    if (s.external) row.external++;
    if (s.linkScope === "anonymous") row.anonymous++;
    if (s.orphan) row.orphans++;
  }
  return [...map.values()].sort((a, b) => b.external - a.external || b.orphans - a.orphans || a.siteName.localeCompare(b.siteName, "fr"));
}

export type ShareFilter = "external" | "anonymous" | "orphans" | "no_expiry" | "external_edit" | "all";

export function matchesShareFilter(s: ClassifiedShare, filter: ShareFilter): boolean {
  switch (filter) {
    case "external": return s.external;
    case "anonymous": return s.linkScope === "anonymous";
    case "orphans": return s.orphan;
    case "no_expiry": return s.issues.includes("no_expiry");
    case "external_edit": return s.issues.includes("external_edit");
    case "all": return true;
  }
}
