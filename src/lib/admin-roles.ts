/**
 * Identifiants de modèle (roleTemplateId) des rôles Entra utilisés par l'application.
 * Source : https://learn.microsoft.com/entra/identity/role-based-access-control/permissions-reference
 * Fichier sans dépendance serveur : importable côté client.
 */
export const ROLE = {
  GLOBAL_ADMIN: "62e90394-69f5-4237-9190-012177145e10",
  PRIVILEGED_ROLE_ADMIN: "e8611ab8-c189-46e8-94e1-60213ab1f814",
  PRIVILEGED_AUTH_ADMIN: "7be44c8a-adaf-4e2a-84d6-ab2649e08a13",
  SECURITY_ADMIN: "194ae4cb-b126-40b2-bd5b-6091b380977d",
  CONDITIONAL_ACCESS_ADMIN: "b1be1c3e-b65d-4f19-8427-f6fa0d97feb9",
  USER_ADMIN: "fe930be7-5e62-47db-91af-98c3a49a38b1",
  HELPDESK_ADMIN: "729827e3-9c14-49f7-bb1b-9608f156bbb8",
  LICENSE_ADMIN: "4d6ac14f-3453-41d0-bef9-a3e0c569773a",
  GROUPS_ADMIN: "fdd7a751-b60b-444a-984c-02652fe8fa1c",
  EXCHANGE_ADMIN: "29232cdf-9323-42fd-ade2-1d097af3e4de",
  EXCHANGE_RECIPIENT_ADMIN: "31392ffb-586c-42d1-9346-e59415a2cc4e",
  AUTHENTICATION_ADMIN: "c4e39bd9-1100-46d3-8c65-fb160da0071f",
  APPLICATION_ADMIN: "9b895d92-2cd3-44c7-9d02-a6ac2d5ea5c3",
  CLOUD_APPLICATION_ADMIN: "158c047a-c907-4556-b7ef-446551a6b5f7",
  TEAMS_ADMIN: "69091246-20e8-4a56-aa4d-066075b2a7a8",
  INTUNE_ADMIN: "3a2c62db-5318-420d-8d74-23affee5d9d5",
  SHAREPOINT_ADMIN: "f28a1f50-f6e7-4571-818b-6a12f2af6b6c",
} as const;

/**
 * Rôles donnant accès à l'application (contrôle à la connexion SSO).
 * NB : « Lecteurs d'annuaire » volontairement exclu — il donnerait accès en lecture à tout le
 * périmètre de l'outil sans intention d'administration (finding M2).
 */
export const SIGNIN_ROLES: ReadonlySet<string> = new Set([
  ROLE.GLOBAL_ADMIN, ROLE.USER_ADMIN, ROLE.HELPDESK_ADMIN, ROLE.LICENSE_ADMIN, ROLE.GROUPS_ADMIN,
  ROLE.EXCHANGE_ADMIN, ROLE.SECURITY_ADMIN, ROLE.AUTHENTICATION_ADMIN, ROLE.APPLICATION_ADMIN, ROLE.TEAMS_ADMIN,
  ROLE.INTUNE_ADMIN, ROLE.PRIVILEGED_ROLE_ADMIN, ROLE.SHAREPOINT_ADMIN,
]);

/** Rôles autorisant les opérations via le pont Exchange (qui agit en app-only). */
export const EXCHANGE_ROLES: ReadonlySet<string> = new Set([
  ROLE.GLOBAL_ADMIN, ROLE.EXCHANGE_ADMIN, ROLE.EXCHANGE_RECIPIENT_ADMIN,
]);

/** Rôles autorisant la modification des inscriptions d'applications (propriétaires, secrets). */
export const APP_ROLES: ReadonlySet<string> = new Set([
  ROLE.GLOBAL_ADMIN, ROLE.APPLICATION_ADMIN, ROLE.CLOUD_APPLICATION_ADMIN,
]);

/** Rôles autorisant les décisions sur les demandes d'élévation Intune EPM. */
export const INTUNE_ROLES: ReadonlySet<string> = new Set([
  ROLE.GLOBAL_ADMIN, ROLE.INTUNE_ADMIN,
]);

/** Rôles autorisant la gestion des attributions de rôles Entra (écran Rôles). */
export const ROLE_ADMIN_ROLES: ReadonlySet<string> = new Set([
  ROLE.GLOBAL_ADMIN, ROLE.PRIVILEGED_ROLE_ADMIN,
]);

/** Rôles autorisant l'analyse des partages SharePoint / OneDrive (noms de fichiers de tout le tenant). */
export const SHAREPOINT_ROLES: ReadonlySet<string> = new Set([
  ROLE.GLOBAL_ADMIN, ROLE.SHAREPOINT_ADMIN,
]);

/** Rôles critiques signalés dans le rapport des administrateurs. */
export const CRITICAL_ROLE_LABELS: Record<string, string> = {
  [ROLE.GLOBAL_ADMIN]: "Administrateur général",
  [ROLE.PRIVILEGED_ROLE_ADMIN]: "Administrateur de rôle privilégié",
  [ROLE.PRIVILEGED_AUTH_ADMIN]: "Administrateur d'authentification privilégié",
  [ROLE.SECURITY_ADMIN]: "Administrateur de la sécurité",
  [ROLE.CONDITIONAL_ACCESS_ADMIN]: "Administrateur de l'accès conditionnel",
};

export const hasAnyRole = (roleTemplateIds: readonly string[], allowed: ReadonlySet<string>) =>
  roleTemplateIds.some((id) => allowed.has(id.toLowerCase()));
