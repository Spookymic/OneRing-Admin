/**
 * Briques communes aux générateurs de rapports Excel (onglet Rapports).
 * Fonctions pures : aucune dépendance à React ni au réseau.
 */

import type { XlsxColumn, XlsxSheet } from "@/lib/xlsx";
import type { M365User } from "@/services/graph/users";
import { ACCOUNT_TYPE_CONFIG, detectAccountType } from "@/lib/account-types";

/** Classeur prêt à télécharger : nom de fichier (sans date ni extension), feuilles et résumé du toast. */
export interface ReportWorkbook {
  baseName: string;
  sheets: XlsxSheet[];
  /** Description affichée dans le toast « Rapport généré ». */
  summary: string;
}

/** Motifs personnalisés de détection des salles / équipements (paramètres d'administration). */
export interface AccountTypePatterns {
  customRoomPatterns: string[];
  customEquipmentPatterns: string[];
}

/** Colonne « Statut du compte » commune aux rapports listant des utilisateurs. */
export const ACCOUNT_STATUS_COL: XlsxColumn = { header: "Statut du compte", key: "statut", width: 16 };
export const STATUS_ENABLED = "Actif";
export const STATUS_DISABLED = "Désactivé";

export const MFA_ON = "Actif";
export const MFA_OFF = "Inactif";

export const yesNo = (v: boolean | null | undefined) => (v == null ? "" : v ? "Oui" : "Non");

/** Libellé du statut d'un compte ; chaîne vide si inconnu. */
export const accountStatusLabel = (enabled: boolean | null | undefined) =>
  enabled == null ? "" : enabled ? STATUS_ENABLED : STATUS_DISABLED;

/** Suffixe du toast mentionnant les comptes désactivés. */
export const disabledSuffix = (n: number) => (n > 0 ? `, dont ${n} compte(s) désactivé(s)` : "");

/** Libellé du type de compte (heuristique de `detectAccountType`). */
export function accountTypeLabel(u: M365User, patterns: AccountTypePatterns): string {
  return ACCOUNT_TYPE_CONFIG[detectAccountType(u, patterns.customRoomPatterns, patterns.customEquipmentPatterns)].label;
}

/** Noms de feuilles Excel uniques (≤31 car., pas de doublon). */
export function makeSheetNamer() {
  const used = new Set<string>();
  return (raw: string): string => {
    const base = (raw || "Feuille").replace(/[\\/?*[\]:]/g, " ").slice(0, 31).trim() || "Feuille";
    let name = base;
    let n = 2;
    while (used.has(name.toLowerCase())) {
      const suffix = ` (${n++})`;
      name = base.slice(0, 31 - suffix.length) + suffix;
    }
    used.add(name.toLowerCase());
    return name;
  };
}

export type StatusLookup = (o: { id?: string | null; upn?: string | null; mail?: string | null }) => string;

/**
 * Statut actif/désactivé d'un objet annuaire, retrouvé dans la liste des comptes (id, puis UPN, puis
 * adresse mail). Chaîne vide si l'objet n'est pas un utilisateur (groupe, contact, appareil…).
 */
export function buildStatusLookup(users: M365User[]): StatusLookup {
  const byId = new Map(users.map((u) => [u.id, u]));
  const byKey = new Map<string, M365User>();
  for (const u of users) {
    byKey.set(u.userPrincipalName.toLowerCase(), u);
    if (u.mail) byKey.set(u.mail.toLowerCase(), u);
  }
  return ({ id, upn, mail }) => {
    const u =
      (id ? byId.get(id) : undefined) ??
      (upn ? byKey.get(upn.toLowerCase()) : undefined) ??
      (mail ? byKey.get(mail.toLowerCase()) : undefined);
    return u ? (u.accountEnabled ? STATUS_ENABLED : STATUS_DISABLED) : "";
  };
}
