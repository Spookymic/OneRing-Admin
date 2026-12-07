# CLAUDE.md — M365 Administrator

## Contexte du projet

Outil d'administration Microsoft 365 centralisé. Remplace les consoles Entra, Exchange et Admin Center.
Cible : administrateurs M365. Echeance MVP : 31/03/2026.

## Regles absolues

- **Ne jamais implementer** la creation ou suppression de comptes utilisateurs (hors perimetre)
- **Toujours verifier** les droits admin du compte connecte avant toute operation
- **Toujours demander confirmation** avant toute modification (suppression, reinitialisation, retrait de licence)
- **Toujours journaliser** chaque modification : qui, quand, quoi (table `audit_logs` via `src/services/audit.ts`)
- **Toujours proposer un rollback** pour les operations reversibles

## Authentification

- SSO Microsoft via NextAuth v4 + Azure AD provider (rôle session `graph`)
- **Compte administrateur local** (provider credentials `local`, rôle session `local`) : accès de secours **sans jeton Graph**, confiné à l'onglet Administration. Table Prisma `LocalAdmin` (hash bcrypt), géré depuis Administration par un admin SSO. Les routes Graph le rejettent nativement (pas d'`accessToken`).
- Les droits sont ceux du compte connecte — pas de role applicatif custom
- **Permissions optionnelles** : `GRAPH_FEATURES` (`epm`, `roles`, `compliance`) ajoute les scopes délégués de `OPTIONAL_SCOPES` (`src/lib/auth.ts`) au login ; ne jamais demander un scope non consenti sans passer par ce mécanisme (bloquerait la connexion). Permissions à déclarer en type **Délégué**
- Token Graph recupere via le callback `jwt` de NextAuth, passe aux services via `getServerSession`
- Appeler `getGraphClient(session.accessToken)` depuis `src/lib/graph.ts` dans chaque API route
- **JWT pur** : pas de PrismaAdapter (supprime pour eviter boucle auth)

## Points techniques importants

- **Prisma v7** : connexion configuree dans `prisma.config.ts` (pas dans `schema.prisma`)
- **Next.js 16** : `params` est une `Promise<{...}>` dans les routes dynamiques — toujours `await params`
- **shadcn/ui v4** : base sur `@base-ui/react`, `Button` n'a plus de prop `asChild` — wrapper avec `<Link>` natif
- **Toast** : utiliser `src/hooks/use-toast.ts` (wrapper sonner) — ne pas importer depuis shadcn directement
- **Select onValueChange** : peut recevoir `string | null` — toujours fournir une valeur par defaut (`v ?? "all"`)
- **listUsers** : ne filtre plus par `userType eq 'Member'` — retourne tous les comptes. Le tri et filtre par type sont cote client via `detectAccountType()` de `src/lib/account-types.ts`

## Types de comptes utilisateurs

La detection du type se fait cote client dans `src/lib/account-types.ts` :

| Type      | Label            | Criteres (heuristique)                                      |
|-----------|------------------|-------------------------------------------------------------|
| user      | Utilisateur      | Member, actif, avec licences                                |
| guest     | Invite           | userType = 'Guest'                                          |
| shared    | Boite partagee   | Member, sans licence, mail present                          |
| room      | Salle            | UPN/displayName contient "room" ou "salle"                  |
| equipment | Equipement       | UPN/displayName contient "equip", "ressource", "imprimante" |
| service   | Compte service   | Member, sans licence, sans mail                             |
| disabled  | Desactive        | accountEnabled = false avec licences                        |

## Conventions de code

- TypeScript strict, pas de `any` sauf adaptateurs tiers documentes
- Validation Zod obligatoire cote serveur avant tout appel Graph API
- Les appels Microsoft Graph passent uniquement par `src/services/graph/`
- **Routes API** : `export const GET = graphRoute({ name, params, body, query, guard, forbidden }, handler)` de `src/lib/api-route.ts` (session, Zod, garde `"exchange" | "apps" | "intune" | "roles" | "sharepoint"`, erreurs). Refus métier : `throw new ApiError(status, message)`. Seules les routes ouvertes au compte local gardent `getServerSession`
- **Rôles** : constantes dans `src/lib/admin-roles.ts`, gardes dans `src/lib/admin-guard.ts` (jamais d'appel Graph direct)
- **Interface** : requêtes partagées `usersQuery` / `groupsQuery` / `skusQuery` (`src/hooks/use-directory.ts`) ; composants `Notice`, `EmptyRow`, `LoadingRow`, `FilterChip` ; dates via `formatDate` / `formatDateTime` / `timeAgo` (`src/lib/format.ts`) ; localStorage via `createLocalStore` (pas de `setState` dans un effet)
- **Tests (Windows)** : lancer `npx vitest run` depuis `C:\…` (majuscule), sinon toutes les suites échouent
- Audit obligatoire dans chaque mutation via `logAudit({ ...actor, ... })` de `src/services/audit.ts`
- Actions audit : `GROUP_MEMBER_ADD/REMOVE`, `GROUP_OWNER_ADD/REMOVE`, `GROUP_CREATE`, `DL_MEMBER_ADD/REMOVE`, `DL_OWNER_ADD/REMOVE`, `DL_CREATE`, `SHARED_MAILBOX_CREATE`, `MAILBOX_PERMISSION_ADD/REMOVE`, `USER_OFFBOARD`, `USER_GROUPS_COPY`, `USER_MAILBOX_ACCESS_COPY`, `COWORK_USAGE_IMPORT/DELETE`, `LOCAL_ADMIN_SET`, `LICENSE_ASSIGN/REMOVE`, `PASSWORD_RESET`, `APP_OWNER_ADD/REMOVE` (annulables), `APP_SECRET_REMOVE` (irréversible), `EPM_ELEVATION_APPROVE/DENY/REVOKE` (approbation annulable par révocation), `ROLE_ASSIGNMENT_ADD/REMOVE` (annulables)

## Structure des dossiers

```text
src/
  app/
    api/
      users/route.ts              # GET tous les comptes (sans filtre userType)
      users/[id]/groups/route.ts  # GET/POST groupes d'un utilisateur
      users/[id]/groups/copy/     # POST copie des groupes vers un autre utilisateur
      users/[id]/shared-mailboxes/  # GET boites partagees (delegations directes) + copy/ POST copie
      users/[id]/reset-password/  # POST reset MDP
      groups/route.ts             # GET liste + POST creation
      groups/[id]/members/        # GET/POST membres
      groups/[id]/owners/         # GET/POST owners
      licenses/route.ts           # GET SKUs
      licenses/[userId]/route.ts  # POST assigner/retirer
      applications/               # GET inventaire securite des applications (inscriptions, permissions, consentements)
      applications/[id]/owners/   # POST ajout/retrait proprietaire (garde isAppAdmin, audit, rollback)
      applications/[id]/secrets/  # DELETE suppression d un secret (irreversible, confirmation SUPPRIMER)
      copilot/usage/              # GET usage Microsoft 365 Copilot (rapport Graph, Reports.Read.All)
      copilot/cowork/             # GET/POST/DELETE imports CSV Copilot Cowork (pas d API Microsoft)
      reports/mfa/                # GET etat MFA de tous les comptes (userRegistrationDetails, repli methodes)
      reports/admins/             # GET comptes administrateurs (roles Entra actifs + eligibles PIM)
      dashboard/posture/          # GET acces conditionnel, confiance MFA invites, synchro AD (Policy.Read.All)
      mailboxes/forwarding/summary/  # GET transferts au niveau boite de tout le tenant (pont Exchange)
      elevations/                 # GET demandes Intune EPM (beta) + [id] POST approve/deny/revoke (garde intune)
      roles/                      # GET roles directs + groupes de role ; assignments/ POST/DELETE ; groups/[id]/members/ (garde roles)
      compliance/                 # GET devices (Intune), secure-score, purview (lecture seule, best-effort)
      sharepoint/sharing/         # GET partages classes (externes, orphelins) + scan/ GET statut, POST lancement analyse (garde sharepoint, lecture seule)
      audit/route.ts              # GET historique
    dashboard/
      page.tsx          # Tableau de bord principal (stats + SKUs + audit recent)
      users/page.tsx
      groups/page.tsx
      groups/[id]/page.tsx
      licenses/page.tsx
      audit/page.tsx
  components/
    layout/
      sidebar.tsx       # Navigation avec lien Dashboard
    users/
      reset-password-dialog.tsx
      user-groups-sheet.tsx     # Panneau lateral groupes utilisateur
    groups/
      add-member-dialog.tsx     # Ajout membre/owner
      create-group-dialog.tsx   # Creation de groupe
    ui/                 # Composants shadcn/ui
  services/
    graph/
      users.ts          # listUsers, getUser, listUserMemberOf, resetUserPassword
      groups.ts         # CRUD groupes + membres + owners
      licenses.ts       # listSubscribedSkus, assignLicense, removeLicense
    audit.ts            # logAudit, getAuditLogs
  lib/
    auth.ts             # Config NextAuth (JWT pur)
    graph.ts            # Factory GraphClient
    prisma.ts           # Singleton PrismaClient
    account-types.ts    # detectAccountType, ACCOUNT_TYPE_CONFIG
    license-names.ts    # SKU_FRIENDLY_NAMES, getSkuFriendlyName
  hooks/
    use-toast.ts        # Wrapper sonner
  types/
    next-auth.d.ts
```

## Workflow de developpement

1. `docker compose up -d postgres` puis `npx prisma db push` puis `npm run dev`
2. Tester les appels Graph sur un tenant de dev avant prod
3. Utiliser `rtk` pour toutes les commandes (voir `~/.claude/CLAUDE.md`)
4. Ne pas committer si TypeScript a des erreurs (`npx tsc --noEmit`)

## Fichiers cles

- [README.md](README.md) — Vue d'ensemble, demarrage rapide, config Azure AD
- [docs/Architecture.md](docs/Architecture.md) — Choix techniques detailles
- [docs/Reprise.md](docs/Reprise.md) — Etat d'avancement et prochaines actions
