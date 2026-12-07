# Reprise de contexte — M365 Administrator

Ce document permet de reprendre le projet rapidement entre deux sessions Claude.

## Résumé du projet

Outil Next.js 16 + TypeScript remplaçant les consoles M365 (Entra, Exchange, Admin Center).
Auth SSO Microsoft (NextAuth v4 + Azure AD). Appels Microsoft Graph API. Audit log PostgreSQL. Échéance : 31/03/2026.

## Version actuelle : 1.40.0 (2026-12-07)

Voir [CHANGELOG.md](../CHANGELOG.md) pour le détail des modifications.

## État d'avancement

| Phase | Statut | Notes |
| ----- | ------ | ----- |
| Cadrage | Terminé | |
| Documentation | Terminé | README, CLAUDE.md, Architecture.md, Reprise.md, CHANGELOG.md |
| Initialisation du projet | Terminé | Next.js 16, Prisma v7, shadcn/ui v4 |
| Infrastructure Docker | Terminé | 3 services : postgres, migrate, app |
| Authentification MSAL | Terminé | NextAuth v4 + JWT pur (sans PrismaAdapter) |
| Validation droits admin au login | Terminé | signIn callback → rôles AD via Graph, AccessDenied/RoleCheckFailed |
| Tableau de bord principal | Terminé | Stats cliquables, anomalies, SKUs, audit récent, précisions types + Actifs/Invités, cartes MFA activé et Administrateurs, cadre Sécurité du tenant (accès conditionnel, MFA invités, redirections externes, synchro AD), cartes Copilot et quotas, anomalies admins sans MFA / désactivés / trop d’admins généraux / ressources connectables (v1.35.0, `src/components/dashboard/`, `/api/dashboard/posture`) |
| Liste utilisateurs | Terminé | Filtres URL, colonnes persistées, tri, scrollbar horizontale |
| Panneau utilisateur (sheet) | Terminé | Groupes, licences, réinit MDP, désactiver/activer, rôles AD, absence |
| Réinitialisation MDP | Terminé | Dialog + API route + audit |
| Gestion groupes | Terminé | Liste avec filtres URL, tri, création de groupe |
| Gestion membres/owners | Terminé | Page detail : liste unifiée membre+owner, ajout avec rôle, tri |
| Gestion licences | Terminé | Cartes SKU + panneau bénéficiaires avec ajout/retrait |
| Audit log | Terminé | Page historique + PostgreSQL, tri, nouveaux labels d'action |
| Interface responsive | Terminé | Sidebar collapsible sur mobile, DashboardShell |
| Accessibilité visuelle | Terminé | 6 modes (monochrome, contraste, daltonisme), localStorage |
| Administration | Terminé | Paramètres locaux, contrôle actions sensibles, mots-clés types, export/import JSON |
| Export CSV connexions | Terminé | 50 entrées + bouton export dans fiche user |
| Noms produits licences | Terminé | skuPartNumber retiré des cartes SKU, EMS mappés |
| Accessibilité contraste | Terminé | CSS variables overrides + règles !important ciblées sur main |
| Export CSV historique | Terminé | Bouton dans onglet Historique |
| Rétention historique | Terminé | Administration → 30/60/90/180/365/illimité |
| Noms licences officiels | Terminé | 609 entrées depuis référence Microsoft officielle |
| Propriétaires groupes | Terminé | Sheet glissant, tri alpha, notice DL (limitation Graph API) |
| Audit paramètres admin | Terminé | POST /api/audit, ADMIN_SETTINGS_UPDATE journalisé |
| Pont Exchange — socle | Terminé | Sidecar `exo-bridge` (pwsh + Pode, app-only cert), `/health` + `/diag/dl` validés |
| Pont Exchange — membres DL | Terminé | Add/Remove via bridge, garde `isExchangeAdmin`, audit `DL_MEMBER_ADD/REMOVE` |
| Pont Exchange — owners DL + création DL | Terminé | `ManagedBy` (lecture+écriture), `New-DistributionGroup`, audit `DL_OWNER_ADD/REMOVE`, `DL_CREATE` |
| Pont Exchange — boîtes partagées | Terminé | Page dédiée, création `New-Mailbox -Shared`, délégations FullAccess/SendAs/SendOnBehalf, audit `SHARED_MAILBOX_CREATE`, `MAILBOX_PERMISSION_ADD/REMOVE` |
| Écran Accès conditionnel & connexions à risque | Terminé | Stratégies CA (`Policy.Read.All`) + détections Identity Protection (`IdentityRiskEvent.Read.All`, licence P2), best-effort |
| Pagination d'affichage | Terminé | Hook `usePagination` + composant `Pagination`, écrans Utilisateurs/Groupes/Accès conditionnel — recherche/tri/sélection/export restent sur tout le jeu filtré |
| Menu utilisateur (sidebar) | Terminé | Administration, Accessibilité, Thème, Accent, Déconnexion regroupés dans un menu déroulant (clic sur le nom/email) |
| Écran Journaux de connexion | Terminé | Analyse `/auditLogs/signIns` (24h/7j) : succès/échec, timeline, top apps/pays/IP, MFA, auth legacy — plafonné à 2000 événements, `AuditLog.Read.All` |
| Écran Postes de travail | Terminé | Vue unifiée Entra/Intune/Autopilot (corrélation deviceId + n° série), « Supprimer partout » (audit `DEVICE_DELETE`, irréversible), badge propriétaire désactivé, tri par colonne, surbrillance doublons de nom — permissions `Device.ReadWrite.All`, `DeviceManagementManagedDevices.ReadWrite.All`, `DeviceManagementServiceConfig.ReadWrite.All` |
| Écran Rapports | Terminé | Générateur d'exports Excel (consolidé + 1 feuille/entité) : membres DL, membres groupes, groupes par utilisateur, propriétaires groupes/DL, utilisateurs & licences, état MFA, comptes administrateurs (v1.35.0, `src/services/graph/identity-reports.ts`, routes `/api/reports/{mfa,admins}`, cache partagé avec le tableau de bord), colonne « Statut du compte » (Actif / Désactivé, rapprochée de la liste des comptes côté client). Routes `/api/reports/{members,owners,user-groups}`, helper `listGroupMembersDetailed`. Lecture seule, aucune nouvelle permission |
| Utilisation des secrets & applications | Terminé | Écran Secrets & certificats : dernière utilisation par secret/certificat (keyId) et par application, origine (création, créateur via audit, propriétaires), filtres « À renouveler en priorité » / « Inutilisés » / « Sans propriétaire », indication sur le tableau de bord (v1.36.0, `src/lib/credential-usage.ts`, rapports beta `appCredentialSignInActivities` + `servicePrincipalSignInActivities`, route `expiring-credentials?usage=1`) |
| Sécurité des applications | Terminé | Écran Applications (v1.37.0) : inscriptions (créateur conservé dans `app_creations` + synchro quotidienne `src/instrumentation.ts`, propriétaires, activité, identifiants fédérés, redirections risquées), permissions applicatives et consentements délégués classés par risque et origine (`src/lib/app-security.ts`, `src/services/graph/app-inventory.ts`). Actions : ajout de propriétaire (audit `APP_OWNER_ADD`, rollback), suppression de secret (`APP_SECRET_REMOVE`, irréversible), garde `isAppAdmin`. Secrets & certificats : durée de validité, filtre « Durée excessive ». À valider avec une session réelle : droits délégués suffisants pour les modifications (sinon `Application.ReadWrite.All`) |
| Connexion des boîtes partagées | Terminé | Colonne Connexion (autorisée / bloquée) dans Boîtes partagées, blocage unitaire ou en masse via `PATCH /api/users/[id]` (audit `ACCOUNT_DISABLE/ENABLE`, annulable). v1.38.0, `src/components/mailboxes/mailbox-signin-dialog.tsx` |
| Revue de code et CVE | Terminé | v1.38.0 : `graphRoute` pour les routes API, rôles et gardes centralisés, hooks et composants partagés, découpage du tableau de bord, de la fiche utilisateur et des rapports, zéro `any` et zéro avertissement ESLint ; `npm audit` à 0, Node 24, image sans npm. Analyse des CVE des images Docker (Trivy) restant à faire |
| Écran Copilot | Terminé | Onglet Microsoft 365 Copilot : rapport Graph v1.0 `getMicrosoft365CopilotUsageUserDetail` (CSV v2, D7/D28/D90/D180) + SKU Copilot + annuaire → adoption, licences à réaffecter, usage par application. Onglet Cowork : pas d'API Microsoft → import du CSV du centre d'admin (`parseCoworkCsv`), table `cowork_usage_imports`, audit `COWORK_USAGE_IMPORT/DELETE` |
| Copie des accès utilisateur | Terminé | Fiche user → Groupes → « Copier vers… » : groupes + délégations boîtes partagées, aperçu (à ajouter / déjà attribué / non copiable), rapport final exportable, annulation. `POST /api/users/[id]/groups/copy` et `/shared-mailboxes/copy`, audit `USER_GROUPS_COPY` / `USER_MAILBOX_ACCESS_COPY` + une entrée par ajout |
| Boîtes partagées d'un utilisateur | Terminé | Onglet « Boîtes partagées » de la fiche user (export + copie), `GET /api/users/[id]/shared-mailboxes`, endpoint pont `GET /mailbox/user-access` (délégations directes) adossé à un index construit par tranches de ~8 s puis mis en cache 30 min (`ExoHelpers.psm1`), progression côté UI (`useUserSharedMailboxes`), garde `isExchangeAdmin` |
| Écran Redirections mail | Terminé | Pour un compte : transferts de boîte + règles de boîte (sortant), boîtes qui lui transfèrent + scan optionnel des règles de tout le tenant (entrant), règles de flux. Endpoint pont `GET /mailbox/forwarding`, lecture seule, garde `isExchangeAdmin` |
| Écran Élévations (Intune EPM) | Terminé | v1.39.0 : liste, approbation / refus / révocation (audit `EPM_ELEVATION_*`, rollback = révocation), notification in-app par sondage 60 s (`ElevationWatcher`, pastille du menu). Graph beta ; `GET /{id}` renvoie 404 → relecture via `$filter=id eq`. Approbation réelle à confirmer en session |
| Écran Rôles | Terminé | v1.39.0 : rôles directs / groupes de rôle, ajout-retrait (audit `ROLE_ASSIGNMENT_ADD/REMOVE`, rollback), garde `roles`, protection du dernier Administrateur général. À valider : éligibles PIM, retrait d'une attribution gérée par PIM |
| Écran Conformité | Terminé | v1.39.0 : postes Intune, Secure Score, Purview (lecture seule, best-effort). À valider : valeurs réelles de `controlStateUpdates.state`, sous-étiquettes sans `$expand` |
| Aperçu des rapports | Terminé | v1.39.0 : bouton « Afficher » (`ReportPreview`, `src/lib/reports/preview.ts`) |
| Permissions optionnelles | Terminé | v1.39.0 : `GRAPH_FEATURES=epm,roles,compliance` (`OPTIONAL_SCOPES` dans `src/lib/auth.ts`) — permissions en type **Délégué** |
| Écran Partages externes | Terminé | v1.40.0 : analyse en arrière-plan (`src/services/sharing-scan.ts`, tables `sharing_scans` / `sharing_entries`), classement pur dans `src/lib/sharing.ts` (externe, orphelins, constats), garde `sharepoint`. À valider : durée réelle sur 932 sites, détection des externes SharePoint (`urn:spo:guest`) |
| Rollback UI | À faire | payloadBefore présent, bouton UI manquant |

## Adaptations techniques notables

- **Prisma v7** : connexion via `prisma.config.ts` + adaptateur `PrismaPg`. Pas d'`url` dans `schema.prisma`.
- **shadcn/ui v4** : base `@base-ui/react`. `Button` sans `asChild`. Links wrappés avec `<Link>` natif.
- **Next.js 16** : `params` est une `Promise<{...}>` dans les routes dynamiques — `await params` obligatoire.
- **Toast** : composant supprimé du registry shadcn v4, remplacé par Sonner + hook `src/hooks/use-toast.ts`.
- **JWT pur** : `PrismaAdapter` retiré — boucle auth infinie causée par conflit DB sessions + stratégie JWT.
- **listUsers** : filtre `userType eq 'Member'` retiré — retourne tout le répertoire. Filtrage côté client.
- **ConsistencyLevel** : header `eventual` + `$count=true` requis sur `/users` pour éviter "Sorting not supported".
- **prisma db push** : utilisé à la place de `migrate deploy` (pas de fichiers de migration générés).

## Fichiers clés

```text
src/
  app/
    dashboard/page.tsx                    # Stats + SKUs + audit récent, précisions types comptes
    auth/error/page.tsx                   # Page erreur auth (AccessDenied, RoleCheckFailed)
    api/
      users/route.ts                      # GET tous comptes
      users/[id]/route.ts                 # PATCH accountEnabled (désactiver/réactiver)
      users/[id]/groups/route.ts          # GET groupes d'un user
      users/[id]/mailbox-settings/route.ts# GET/PATCH absence mail (OOO)
      users/[id]/teams-presence/route.ts  # POST statut Teams
      users/[id]/roles/route.ts           # GET/POST rôles AD d'un user
      roles/route.ts                      # GET tous les rôles AD du tenant
      security/
        conditional-access-policies/route.ts # GET stratégies CA (Policy.Read.All)
        risky-sign-ins/route.ts              # GET détections Identity Protection (IdentityRiskEvent.Read.All, licence P2)
        sign-ins/route.ts                    # GET analyse journaux de connexion (AuditLog.Read.All, plafonné à 2000 events)
      groups/route.ts                     # GET liste + POST création
      groups/[id]/members/route.ts
      groups/[id]/owners/route.ts
      licenses/[userId]/route.ts
      audit/route.ts
    dashboard/
      users/page.tsx                      # Filtres type compte, tri colonnes
      groups/page.tsx                     # Tri colonnes, bouton créer groupe
      groups/[id]/page.tsx                # Owners + membres fusionnés, tri
      licenses/page.tsx
      audit/page.tsx                      # Tri, labels actions v1.2.0
      admin/page.tsx                      # Paramètres locaux
      conditional-access/page.tsx         # Onglets stratégies CA / connexions à risque
      sign-in-logs/page.tsx                # Analyse journaux de connexion (stats, timeline, top N, tableau)
  components/
    users/
      user-groups-sheet.tsx               # + désactiver/activer, onglet Rôles, onglet Absence
      reset-password-dialog.tsx
    groups/
      add-member-dialog.tsx
      create-group-dialog.tsx
  services/exchange/                      # Pont Exchange Online (sidecar) — non couvert par Graph
    client.ts                             # bridgeFetch (X-Bridge-Secret, EXO_BRIDGE_URL)
    distribution-groups.ts                # membres + owners + création DL
    shared-mailboxes.ts                   # boîtes partagées : liste, création, délégations
    forwarding.ts                         # redirections mail depuis / vers un compte (lecture)
  app/dashboard/mail-forwarding/page.tsx  # Écran Redirections mail (recherche compte, depuis/vers, règles de flux)
  app/api/mailboxes/forwarding/route.ts   # GET ?account=&scanRules=0|1 (garde isExchangeAdmin)
  app/dashboard/mailboxes/page.tsx        # Liste boîtes partagées + création + délégations
  app/api/mailboxes/                      # GET/POST liste+création, [id]/permissions GET/POST
  components/mailboxes/                   # create-shared-mailbox, mailbox-delegations-sheet, add-delegation
  services/graph/
    users.ts                              # + updateUserEnabled, getMailboxSettings, updateMailboxSettings, setTeamsStatusMessage
    groups.ts                             # + isExchangeManagedGroup
    licenses.ts
    roles.ts                              # listDirectoryRoles, listUserRoles, assignRole, removeRole
    security.ts                           # listConditionalAccessPolicies, listRiskyDetections
    signins.ts                            # listTenantSignIns (plafonné), computeSignInStats
  lib/
    account-types.ts                      # detectAccountType, ACCOUNT_TYPE_CONFIG
    license-names.ts
    auth.ts                               # + signIn callback rôles AD, scopes Policy.Read.All / IdentityRiskEvent.Read.All
    admin-roles.ts                        # Rôles Entra (ROLE, SIGNIN_ROLES, EXCHANGE_ROLES, APP_ROLES)
    admin-guard.ts                        # isExchangeAdmin / isAppAdmin / requireExchangeAdmin / requireAppAdmin
    api-route.ts                          # graphRoute : enrobage commun des routes API (session, Zod, gardes, erreurs)
    api-error.ts                          # ApiError, errorMessage, graphStatus
    local-store.ts                        # createLocalStore / useIsClient (localStorage réactif)
    group-kinds.ts                        # groupTypeOf, isExchangeManagedGroup, libellés
    admin-settings.ts                     # + showDisableUser, showUserRoles
    use-sort.ts                           # Hook générique tri colonnes
    use-pagination.ts                     # Hook générique pagination d'affichage
  components/ui/
    sortable-head.tsx                     # Composant en-tête de colonne triable
    pagination.tsx                        # Composant pagination (page/taille de page)
  services/audit.ts                       # + ACCOUNT_DISABLE/ENABLE, ROLE_ASSIGN/REMOVE, OOO_UPDATE, TEAMS_STATUS_UPDATE
```

## Prochaines actions prioritaires

1. **Rollback UI** — ajouter bouton "Annuler" sur les lignes d'audit rollbackables (membres, licences)
2. **Gestion erreurs Graph** — affichage lisible des erreurs 403 / throttling Microsoft
3. **Types de compte améliorés** — utiliser `/places/microsoft.graph.room` et `/places/microsoft.graph.equipment` pour détecter salles/équipements de façon fiable
4. **Tests** — API routes avec MSW pour mocker Graph API
5. **Admin SSO** — déplacer la config Azure AD dans l'onglet Administration
6. **Administrateur local** — compte sans accès Graph, uniquement gestion de l'application

## Commandes utiles

```bash
# Développement local
docker compose up -d postgres
npx prisma db push
npm run dev

# Build et déploiement
docker compose up -d --build

# Logs
docker compose logs -f app

# Vérification TypeScript
npx tsc --noEmit
```

## Questions ouvertes

- Hébergement cible : on-premise Docker. Accès par domaine HTTPS via Caddy (`tls internal`) — voir [Deploiement-domaine.md](Deploiement-domaine.md). Reste à trancher : domaine définitif + distribution de la CA interne (GPO) ou bascule DNS-01 pour des certificats publiquement reconnus. Procédure Proxmox VE complète (VM, sauvegardes `deploy/`, supervision, mises à jour) : [Deploiement-Proxmox.md](Deploiement-Proxmox.md). **Prérequis prod** : remplacer `prisma db push --accept-data-loss` par `prisma migrate deploy`.
- **Pont Exchange Online** (DL, groupes mail-enabled, boîtes partagées) : cadré dans [ADR-001-pont-exchange.md](ADR-001-pont-exchange.md). Décision : sidecar PowerShell Docker on-premise, livraison par étapes (DL membres en premier). En attente du provisionnement tenant (app reg + certificat + rôle Exchange Admin).
- ~~Pagination côté serveur pour les tenants de très grande taille (> 999 utilisateurs) ?~~ → l'API gérait déjà la boucle `@odata.nextLink` (`graphFetchAll`) ; ajout d'une pagination d'affichage côté client (v1.28.0) pour le rendu. Une vraie pagination serveur (page/curseur sur l'API + recherche/tri serveur) resterait à évaluer si le rendu redevenait un problème sur un tenant réellement massif.
