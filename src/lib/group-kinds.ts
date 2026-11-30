/**
 * Type d'un groupe (Microsoft 365, sécurité, distribution…) et libellés associés.
 * Règle unique, sans dépendance serveur : importable côté client comme côté serveur.
 */

export type GroupType = "unified" | "distribution" | "security" | "sharedMailbox";

interface GroupFlags {
  groupTypes?: string[] | null;
  mailEnabled?: boolean | null;
  securityEnabled?: boolean | null;
}

const isUnified = (g: Pick<GroupFlags, "groupTypes">) => (g.groupTypes ?? []).includes("Unified");

/** Type d'un groupe d'après ses attributs Graph (les sécurité à extension mail restent « sécurité »). */
export function groupTypeOf(g: GroupFlags): GroupType {
  if (isUnified(g)) return "unified";
  if (g.mailEnabled && !g.securityEnabled) return "distribution";
  return "security";
}

/**
 * Vrai si la gestion des membres relève d'Exchange (et non de Graph) : listes de distribution
 * classiques et groupes de sécurité à extension de messagerie. Les groupes Microsoft 365 et les
 * groupes de sécurité purs restent sur Graph.
 */
export function isExchangeManagedGroup(g: Pick<GroupFlags, "mailEnabled" | "groupTypes">): boolean {
  return Boolean(g.mailEnabled) && !isUnified(g);
}

/** Libellé court (pastilles, colonnes). */
export const GROUP_TYPE_SHORT: Record<GroupType, string> = {
  unified: "M365",
  security: "Sécurité",
  distribution: "Distribution",
  sharedMailbox: "Boîte partagée",
};

/** Libellé complet (exports Excel). */
export const GROUP_TYPE_LABEL: Record<GroupType, string> = {
  unified: "Microsoft 365",
  security: "Sécurité",
  distribution: "Distribution",
  sharedMailbox: "Boîte partagée",
};
