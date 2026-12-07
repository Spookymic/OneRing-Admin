/**
 * Contrôle des rôles du compte connecté avant une opération sensible.
 *
 * Graph refuse déjà ce que le compte n'a pas le droit de faire ; ces gardes s'appliquent en plus
 * (règle « toujours vérifier les droits admin du compte connecté »), et surtout au pont Exchange,
 * qui agit en app-only avec un rôle Exchange Administrator — donc PAS avec les droits du compte
 * connecté (voir docs/ADR-001-pont-exchange.md, §4).
 */
import { APP_ROLES, EXCHANGE_ROLES, INTUNE_ROLES, ROLE_ADMIN_ROLES, SHAREPOINT_ROLES, hasAnyRole } from "@/lib/admin-roles";
import { ApiError } from "@/lib/api-error";
import { listMyRoleTemplateIds } from "@/services/graph/roles";

async function hasRole(accessToken: string, allowed: ReadonlySet<string>): Promise<boolean> {
  try {
    return hasAnyRole(await listMyRoleTemplateIds(accessToken), allowed);
  } catch {
    return false;
  }
}

/** Vrai si le compte connecté possède un rôle Exchange (ou Administrateur général). */
export const isExchangeAdmin = (accessToken: string) => hasRole(accessToken, EXCHANGE_ROLES);

/** Vrai si le compte connecté peut administrer les applications (ou Administrateur général). */
export const isAppAdmin = (accessToken: string) => hasRole(accessToken, APP_ROLES);

/** Vrai si le compte connecté est administrateur Intune (ou Administrateur général). */
export const isIntuneAdmin = (accessToken: string) => hasRole(accessToken, INTUNE_ROLES);

/** Vrai si le compte connecté peut gérer les rôles Entra (Administrateur général ou de rôle privilégié). */
export const isRoleAdmin = (accessToken: string) => hasRole(accessToken, ROLE_ADMIN_ROLES);

/** Vrai si le compte connecté est administrateur SharePoint (ou Administrateur général). */
export const isSharePointAdmin = (accessToken: string) => hasRole(accessToken, SHAREPOINT_ROLES);

/** Lève une erreur 403 `exchange_forbidden` si le compte n'est pas administrateur Exchange. */
export async function requireExchangeAdmin(accessToken: string): Promise<void> {
  if (!(await isExchangeAdmin(accessToken))) throw new ApiError(403, "exchange_forbidden");
}

/** Lève une erreur 403 `app_forbidden` si le compte n'administre pas les applications. */
export async function requireAppAdmin(accessToken: string): Promise<void> {
  if (!(await isAppAdmin(accessToken))) throw new ApiError(403, "app_forbidden");
}

/** Lève une erreur 403 `intune_forbidden` si le compte n'est pas administrateur Intune. */
export async function requireIntuneAdmin(accessToken: string): Promise<void> {
  if (!(await isIntuneAdmin(accessToken))) throw new ApiError(403, "intune_forbidden");
}

/** Lève une erreur 403 `roles_forbidden` si le compte ne peut pas gérer les rôles Entra. */
export async function requireRoleAdmin(accessToken: string): Promise<void> {
  if (!(await isRoleAdmin(accessToken))) throw new ApiError(403, "roles_forbidden");
}

/** Lève une erreur 403 `sharepoint_forbidden` si le compte n'est pas administrateur SharePoint. */
export async function requireSharePointAdmin(accessToken: string): Promise<void> {
  if (!(await isSharePointAdmin(accessToken))) throw new ApiError(403, "sharepoint_forbidden");
}
