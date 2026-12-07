# Changelog

All notable changes to OneRing Admin are documented in this file.

## [1.40.0] — 2026-12-07

### Fonctionnalité — Partages externes SharePoint / OneDrive

- **Nouvel écran Partages externes**, en lecture seule. Il inventorie les fichiers et dossiers partagés explicitement : **comment** (lien « Tout le monde », lien organisation, lien à des personnes, accès direct), **avec qui** (invité Entra, externe SharePoint hors annuaire, domaine externe), quel droit et jusqu'à quand.
- **Partages orphelins** : destinataire supprimé ou désactivé dans Entra, ou OneDrive dont le propriétaire est supprimé ou désactivé. Autres constats : lien anonyme, lien externe sans expiration, lien expiré, droit de modification externe, lien sans destinataire.
- Trois vues :
  - **Partages** : filtres externes, anonymes, orphelins, sans expiration, modification externe ;
  - **Avec qui** : destinataires externes, domaine, nombre de ressources et de sites ;
  - **Par site**.
- Export Excel sur trois feuilles.
- **Analyse en arrière-plan** côté serveur, avec ou sans les OneDrive. Elle parcourt les sites via `getAllSites` et le delta des bibliothèques (`Prefer: hierarchicalsharing`), puis lit les permissions des éléments partagés. Le jeton app-only `Sites.Read.All` est déjà requis. La progression se suit à l'écran, et on peut quitter la page pendant l'analyse. Les résultats sont stockés dans les tables `sharing_scans` et `sharing_entries`, et seules les 3 dernières analyses sont conservées. Les constats d'annuaire sont recalculés à chaque affichage.
- Garde `sharepoint` : rôle Administrateur SharePoint ou Administrateur général. Le rôle **Administrateur SharePoint** permet désormais de se connecter.

## [1.39.0] — 2026-12-01

### Fonctionnalité — Élévations Intune EPM

- **Nouvel écran Élévations** : demandes d'élévation « validées par le support » d'Endpoint Privilege Management (API Graph beta `deviceManagement/elevationRequests`, 30 jours d'historique). Il affiche l'utilisateur, le poste, le fichier, l'éditeur, le motif et le statut, avec filtres, recherche et export Excel.
- **Approuver / Refuser / Révoquer** avec une justification obligatoire. Audit `EPM_ELEVATION_APPROVE/DENY/REVOKE`. Une approbation s'annule par révocation, depuis le toast ou l'Historique.
- **Notification dans l'application** : vérification toutes les minutes (Graph ne propose pas de notification de changement pour ces demandes). Un toast signale chaque nouvelle demande, et une pastille dans le menu affiche le nombre de demandes en attente.
- Garde `intune` : rôle Administrateur Intune ou Administrateur général.
- Graph répond 404 à `GET elevationRequests/{id}` alors que la demande existe. La demande est donc relue via la collection filtrée sur l'identifiant, qui doit être un GUID.

### Fonctionnalité — Gestion des rôles

- **Nouvel écran Rôles** : il sépare les **rôles directs** (comptes, applications) des **groupes de rôle** (groupes attribuables à un rôle, avec leurs membres). Les attributions éligibles PIM s'affichent quand elles sont lisibles.
- Ajout et retrait d'attributions (`ROLE_ASSIGNMENT_ADD/REMOVE`, annulables) et des membres d'un groupe de rôle (`GROUP_MEMBER_ADD/REMOVE`). Le retrait du dernier Administrateur général est refusé.
- Garde `roles` : rôle Administrateur de rôle privilégié ou Administrateur général.

### Fonctionnalité — Conformité

- **Nouvel écran Conformité**, en lecture seule, avec trois onglets :
  - **Postes** (Intune) : état de conformité, répartition par système, stratégies, paramètres en échec ;
  - **Secure Score** : score, évolution, recommandations ;
  - **Purview** : étiquettes de confidentialité et de rétention.
- Chaque section se désactive proprement si sa permission ou sa licence manque.

### Fonctionnalité — Aperçu des rapports

- Écran Rapports : un bouton **Afficher** montre le rapport dans la fenêtre, avec un onglet par feuille, un filtre, le tri par colonne et un affichage progressif. Le bouton **Exporter** télécharge directement le fichier Excel.

### Configuration

- **`GRAPH_FEATURES`** (`epm`, `roles`, `compliance`) : les permissions déléguées optionnelles ne sont demandées au login que pour les fonctionnalités activées. Demander un scope sans consentement bloquerait la connexion. Ces permissions sont à ajouter en type **Délégué** (voir README).
- Les rôles **Administrateur Intune** et **Administrateur de rôle privilégié** permettent désormais de se connecter.
- `useToast` renvoie une référence stable, ce qui évite les effets relancés à chaque rendu.

## [1.38.0] — 2026-11-30

### Fonctionnalité — Connexion des boîtes partagées

- **Écran Boîtes partagées** : nouvelle colonne **Connexion** (*autorisée* / *bloquée*), avec tri, filtres et export Excel. Elle est déduite du compte Entra de chaque boîte, dont l'identifiant est le même que celui de la boîte.
- Bandeau listant les boîtes qui autorisent encore la connexion directe, avec un bouton **Tout bloquer**.
- **Bloquer / Autoriser** la connexion boîte par boîte ou en masse. La confirmation affiche la liste des boîtes concernées.
  - Le compte est désactivé, mais la boîte aux lettres et ses délégations continuent de fonctionner.
  - Chaque compte modifié est audité (`ACCOUNT_DISABLE` / `ACCOUNT_ENABLE`) et annulable depuis l'Historique ou depuis le bouton *Annuler* du toast.

### Sécurité — Correction des CVE

- **`npm audit`** : de 59 vulnérabilités (7 critiques, 31 élevées) à **0**.
  - `next` passe de 16.1.6 à 16.4.6 (request smuggling dans les rewrites, cache d'images…), avec `eslint-config-next` aligné.
  - `next-auth`, `prisma`, `zod` et les dépendances indirectes sont mis à jour par `npm audit fix`.
  - `@auth/prisma-adapter` est retiré : il n'était plus utilisé depuis le passage en JWT pur.
  - `vitest` passe de 2 à 5 (avec `vite` 8) ; sa configuration devient `vitest.config.mts`.
  - Deux versions sont forcées par `overrides` plutôt que d'accepter les rétrogradations proposées par l'audit : `uuid` ^11.1.1 (utilisé par `exceljs`) et `effect` 3.22.5 (utilisé par la CLI Prisma).
- **Image applicative** :
  - `node:20` (en fin de vie depuis avril 2026) est remplacé par `node:24-alpine` ;
  - les paquets système sont mis à jour à chaque build (`apk upgrade`) ;
  - npm, npx et yarn sont retirés de l'image finale.
- **Image exo-bridge** : `apt-get upgrade` au build.
- **Windows** : avec vitest 5, il faut lancer les tests depuis `C:\…` (lettre de lecteur en majuscule). Voir `vitest.config.mts`.

### Refactorisation (comportement inchangé)

- **Routes API** :
  - un enrobage commun, `graphRoute` (`src/lib/api-route.ts`), gère la session, la validation Zod des paramètres, du corps et de la requête, la garde de rôle, la traduction des erreurs et la journalisation. 58 routes sont converties ;
  - `auditActor` fournit l'auteur des entrées d'audit ;
  - les refus métier passent par `ApiError` (`src/lib/api-error.ts`) ;
  - les erreurs Graph 4xx conservent leur statut au lieu de devenir des 500, et les erreurs de validation renvoient un message texte.
- **Rôles** :
  - les rôles Entra sont définis à un seul endroit, `src/lib/admin-roles.ts` ;
  - les gardes `isExchangeAdmin`, `isAppAdmin` et `require*` sont dans `src/lib/admin-guard.ts` ;
  - plus aucun appel Graph n'est fait hors de `src/services/graph/`.
- **Interface** :
  - les requêtes partagées `usersQuery`, `groupsQuery` et `skusQuery` sont dans `src/hooks/use-directory.ts` ;
  - nouveaux composants `Notice`, `EmptyRow`, `LoadingRow` et `FilterChip` ;
  - nouveaux utilitaires `formatDate`, `formatDateTime` et `timeAgo` ;
  - la détection du type de groupe est centralisée dans `src/lib/group-kinds.ts`.
- **Découpage des trois plus gros fichiers** :
  - le tableau de bord passe de 1 638 à 269 lignes (`src/components/dashboard/`, hook `useDashboardData`) ;
  - la fiche utilisateur passe de 1 046 à 70 lignes (un composant par onglet dans `src/components/users/user-sheet/`) ;
  - l'écran Rapports passe de 875 à 432 lignes (générateurs purs et testés dans `src/lib/reports/`).
- **Stockage local** : `createLocalStore` et `useIsClient` (`src/lib/local-store.ts`) remplacent les `setState` dans des effets. Les paramètres d'administration, le mode d'accessibilité, la couleur d'accent, les colonnes et les anomalies masquées sont désormais synchronisés entre écrans et entre onglets.
- **Qualité** : plus aucun `any`, 0 erreur et 0 avertissement ESLint, et 68 tests (contre 54).

## [1.37.0] — 2026-11-26

### Fonctionnalité v1.37.0 — Sécurité des applications

- **Nouvel écran Applications** (menu latéral), en trois onglets, avec un export Excel de trois feuilles :
  - **Inscriptions** : une ligne par inscription d'application du tenant, avec :
    - sa date de création et son créateur, ses propriétaires (bouton **désigner** / **ajouter**) ;
    - son activité : *Active*, *Dormante (90 j+)*, *Jamais utilisée* ou *Récente*, une application créée il y a moins de 90 jours n'étant jamais déclarée dormante ;
    - ses secrets, certificats, identifiants expirés et de durée excessive ;
    - ses **identifiants fédérés** (émetteur et sujet : GitHub Actions, Kubernetes, autre tenant…) ;
    - ses **adresses de redirection risquées** : HTTP non chiffré, joker, tunnel de développement (ngrok…), sous-domaine de plateforme mutualisée réclamable (azurewebsites.net, herokuapp.com…) ;
    - ses **permissions sensibles**.
  - Filtres de l'onglet *Inscriptions* : *Permissions sensibles*, *Dormantes*, *Sans propriétaire*, *Identifiants longue durée*, *Redirections risquées*, *Identifiants fédérés*.
  - **Permissions applicatives** : droits accordés à chaque application d'entreprise (sans utilisateur), groupés par ressource. Chaque permission est classée par niveau de risque :
    - *Critique* : élévation jusqu'à administrateur général, par exemple `RoleManagement.ReadWrite.Directory`, `AppRoleAssignment.ReadWrite.All`, `Application.ReadWrite.All`, `full_access_as_app` ;
    - *Élevé* : accès massif aux mails, fichiers et conversations ;
    - *Standard* pour le reste.
  - **Consentements délégués** : droits d'agir au nom des utilisateurs. L'onglet indique si le consentement vient d'un administrateur pour toute l'organisation ou de chaque utilisateur (avec leur nombre), les autorisations accordées et leur risque.
  - Filtres des deux onglets de droits : risque, et origine (*Tierces*, *Éditeur non vérifié*, *Internes*, *Microsoft*, *Identités managées*). Le filtre *Tierces* est actif par défaut sur les consentements.
- **Secrets & certificats** :
  - **durée de validité** de chaque identifiant, et filtre **Durée excessive** : plus de 12 mois pour un secret, plus de 24 mois pour un certificat ;
  - lien **désigner** sur les applications sans propriétaire ;
  - bouton **Supprimer** sur chaque secret, en rouge pour les inutilisés.
- **Actions** :
  - **Ajouter un propriétaire** : étape de confirmation, audit `APP_OWNER_ADD`, annulation immédiate depuis le message de confirmation ou depuis l'Historique (rollback `APP_OWNER_REMOVE`).
  - **Supprimer un secret** : **irréversible**, car la valeur d'un secret ne peut pas être recréée. La confirmation est renforcée : il faut saisir `SUPPRIMER`. Un avertissement s'affiche si le secret a servi récemment. Audit `APP_SECRET_REMOVE`, avec le nom, le keyId et les dates du secret. Les certificats ne sont pas concernés, leur retrait exigeant une preuve de possession de la clé.
  - Les deux actions vérifient d'abord que le compte connecté a le rôle Administrateur d'applications, Administrateur d'applications cloud ou Administrateur général (`src/lib/app-admin-guard.ts`).
- **Créateur des applications conservé** : les événements *Add application* du journal d'audit Entra, purgés au bout d'environ 30 jours, sont recopiés dans la table `app_creations`. La copie a lieu à chaque consultation et chaque jour, par une tâche de fond démarrée par `src/instrumentation.ts` avec le jeton applicatif.
- Le toast (`use-toast`) accepte un bouton d'action, utilisé pour l'annulation immédiate.
- **Sources Graph** :
  - `/applications`, avec propriétaires puis identifiants fédérés, en deux appels car un seul `$expand` est autorisé ;
  - `/servicePrincipals?$expand=appRoleAssignments`, plus les rôles des ressources par `$batch` ;
  - `/oauth2PermissionGrants` ;
  - les rapports d'activité déjà utilisés en 1.36.0.
- **Nouvelles routes** :
  - `GET /api/applications` ;
  - `POST /api/applications/[id]/owners` ;
  - `DELETE /api/applications/[id]/secrets`.
- Les modifications passent par les droits délégués existants (`Directory.ReadWrite.All`). Si Graph les refuse, ajouter `Application.ReadWrite.All` (délégué) à l'inscription OneRing, avec consentement administrateur.
- Tests : `src/lib/app-security.test.ts`.

## [1.36.0] — 2026-11-26

### Fonctionnalité v1.36.0 — Utilisation des secrets, certificats et applications

- **Écran Secrets & certificats** :
  - nouvelle colonne **Dernière utilisation** pour chaque secret ou certificat, avec un statut *Utilisé*, *Inutilisé depuis 90 j+* ou *Aucune utilisation enregistrée* ;
  - sous le nom de chaque application, sa dernière connexion et sa nature : applicative (secret ou certificat) et/ou au nom d'utilisateurs ;
  - filtres **À renouveler en priorité**, pour ce qui expire sous 30 jours (ou est déjà expiré) et est encore utilisé, et **Inutilisés**, pour ce qui n'a pas servi depuis 90 jours ou jamais. Ces derniers sont des candidats à la suppression, à vérifier avec le propriétaire, un traitement annuel pouvant ne pas apparaître ;
  - **origine de l'application** sous son nom : date de création, puis créateur exact d'après le journal d'audit (*Add application*, conservé environ 30 jours). Pour les applications plus anciennes, ses **propriétaires**, le créateur depuis le portail en faisant partie d'office. Sinon, la mention *aucun propriétaire* ;
  - filtre **Sans propriétaire** : personne n'est responsable du renouvellement de ces applications ;
  - export Excel enrichi : Key ID, date de création, créateur, propriétaires, dernière utilisation, statut, priorité et activité de l'application.
- **Tableau de bord** : chaque élément du cadre *Certificats / secrets à renouveler* indique s'il est encore utilisé, ou s'il vaut mieux le supprimer que le renouveler.
- Sources : rapports Entra `appCredentialSignInActivities` et `servicePrincipalSignInActivities` (API beta, préversion), rapprochés par `keyId` et `appId`. Ils requièrent `AuditLog.Read.All`, déjà déclarée, et un rôle de lecture. Sans ces droits, l'écran fonctionne comme avant et affiche un bandeau.
- La route `GET /api/security/expiring-credentials` accepte un nouveau paramètre `usage=1` ; ses paramètres sont maintenant validés par Zod.
- Tests : `src/lib/credential-usage.test.ts`.

## [1.35.0] — 2026-11-26

### Fonctionnalité v1.35.0 — Rapports État MFA et Comptes administrateurs

- **Onglet Rapports**, deux nouveaux rapports couvrant tout le tenant :
  - **État MFA des comptes** : MFA actif / inactif, méthodes enregistrées, méthode par défaut, capacité sans mot de passe, **origine (Interne / Invité)**, type et statut du compte, colonne *Administrateur*. Feuilles :
    - *Synthèse* : taux MFA des internes, des invités et écart en points ;
    - *Internes vs invités* : comptes, MFA actif, MFA inactif et pourcentage, pour les comptes utilisateurs internes, tous les comptes internes activés, les invités activés et le total ;
    - *Internes sans MFA*, *Invités sans MFA* et *Tous les comptes*.
  - Pour les invités, seules les méthodes enregistrées **dans ce tenant** sont visibles. Un invité qui fait son MFA dans son tenant d'origine apparaît donc « Inactif » ; c'est normal si les paramètres d'accès inter-locataires font confiance à ce MFA. La synthèse le rappelle.
  - **Comptes administrateurs** : détenteurs d'un rôle Entra, y compris via un groupe attribuable à un rôle (colonne *Via groupe*), avec les rôles critiques signalés (administrateur général, de rôle privilégié, d'authentification privilégié, de la sécurité, de l'accès conditionnel), le statut du compte et l'état MFA. Feuilles *Synthèse*, *Par compte* et *Attributions*.
- **Tableau de bord**, deux nouvelles cartes cliquables qui ouvrent le rapport correspondant :
  - **MFA activé — internes** : taux MFA des comptes utilisateurs actifs (membres activés et licenciés, hors boîtes partagées, salles et comptes de service), avec en sous-titre le taux des invités activés pour comparaison.
  - **Administrateurs** : nombre de comptes, dont administrateurs généraux et administrateurs sans MFA.
- Sources Graph :
  - MFA : `/reports/authenticationMethods/userRegistrationDetails`, qui demande une licence Entra ID P1 et un rôle de lecture des rapports. En cas de refus, l'application lit les méthodes compte par compte par `$batch`, limité aux membres activés.
  - Administrateurs : `/directoryRoles` et leurs membres, les groupes étant développés en membres transitifs. Les attributions éligibles PIM (`roleEligibilityScheduleInstances`) sont incluses si le tenant a Entra ID P2 ; sinon, la synthèse indique qu'elles ne sont pas lisibles.
- Le rapport d'inscription Entra écrit `userType` en minuscules (`guest`), contrairement à la liste des comptes (`Guest`). La valeur est normalisée et la détection de l'origine ignore la casse.
- Correctif technique : l'appel PIM envoie un `Accept-Language` explicite, car le service rejette la valeur `*` envoyée par défaut par `fetch` (400 *CultureNotFoundException*).
- Nouvelles routes en lecture seule : `GET /api/reports/mfa` et `GET /api/reports/admins`. Les deux rapports partagent leur cache avec le tableau de bord (React Query, 10 min). Aucune nouvelle permission n'est requise.
- Lien direct vers un rapport : `/dashboard/reports?report=<id>`.
- Tests : `src/lib/identity-reports.test.ts` (synthèses, périmètre MFA, rôles critiques).

### Fonctionnalité v1.35.0 — Tableau de bord : sécurité du tenant et usage

- **Nouvelles anomalies**, désormais triées par gravité :
  - *Administrateurs sans MFA* (gravité haute) ;
  - *Comptes désactivés détenant encore un rôle d'administrateur* (haute) ;
  - *Trop d'administrateurs généraux* : 5 ou plus, Microsoft recommandant d'en avoir moins de 5 (moyenne) ;
  - *Boîtes partagées / salles dont la connexion est autorisée* (moyenne). Les boîtes partagées sont identifiées par le pont Exchange ; sans pont, seules les salles et équipements détectés par nom sont contrôlés.
- **Cadre « Sécurité du tenant »**, quatre tuiles avec statut OK / À vérifier / Indisponible :
  - *Accès conditionnel* : stratégies actives et en mode rapport ; MFA imposé aux administrateurs généraux et à tous les utilisateurs ; paramètres de sécurité par défaut. Les exclusions ne sont pas évaluées.
  - *MFA des invités* : MFA du tenant d'origine accepté ou non, par défaut et par organisation partenaire. Associé au taux MFA des invités, il indique si ce taux est un vrai problème.
  - *Redirections externes* : boîtes transférées vers un domaine non accepté. Nouvelle route du pont `GET /mailbox/forwarding-summary`, un seul appel filtré ; les règles de boîte ne sont pas incluses.
  - *Synchronisation AD* : âge de la dernière synchronisation, alerte au-delà de 3 h ; « annuaire 100 % cloud » si la synchronisation n'est pas activée.
- **Cartes d'usage** : *Adoption Copilot (28 j)* (utilisateurs actifs, licences inutilisées) et *Espaces remplis à 90 % ou plus* (boîtes aux lettres et OneDrive). Elles partagent le cache des écrans Copilot et Stockage.
- Nouvelles routes en lecture seule :
  - `GET /api/dashboard/posture` (`Policy.Read.All` et `Organization.Read.All`, déjà déclarées). Chaque bloc est indépendant : un refus n'en bloque pas un autre.
  - `GET /api/mailboxes/forwarding/summary`, réservée aux comptes ayant un rôle Exchange.
- **Écran Redirections mail : vue d'ensemble du tenant**, affichée tant qu'aucun compte n'est analysé. Avant, la tuile du tableau de bord menait à un écran vide.
  - Contenu : tous les transferts au niveau boîte, avec badge *Externe*, filtre « vers l'extérieur uniquement », recherche, export Excel et bouton *Analyser* par boîte.
  - La tuile ouvre `/dashboard/mail-forwarding?view=external`, déjà filtré.
- Cartes cliquables du tableau de bord : le chevron est placé en haut à droite. Le composant `Card` est en colonne, ce qui le faisait tomber sous le texte.
- Tests : `src/lib/security-posture.test.ts` (évaluation des stratégies, héritage de la confiance par les partenaires, synchronisation bloquée).

### Documentation — Déploiement Proxmox VE

- Nouveau guide `docs/Deploiement-Proxmox.md` : VM Debian 12, secrets de production, Entra, HTTPS, recette, sauvegardes, supervision, mises à jour et retour arrière, check-list.
- Nouveau dossier `deploy/` : `daemon.json` (rotation des logs Docker), `backup-db.sh` (dump quotidien contrôlé avec rétention), `restore-db.sh` (restauration avec confirmation et sauvegarde préalable), `onering-backup.cron`.
- Point signalé : `migrate` utilise `prisma db push --accept-data-loss`, à remplacer par `prisma migrate deploy` avant la production.

## [1.34.1] — 2026-11-24

### Amélioration v1.34.1 — Statut des comptes dans les rapports

- **Onglet Rapports** : colonne **« Statut du compte »** (Actif / Désactivé) dans tous les rapports listant des utilisateurs, feuille consolidée et feuilles par entité :
  - *Membres de listes de distribution* et *Membres de groupes* : statut de chaque membre de type utilisateur (vide pour les groupes imbriqués, contacts, appareils) ;
  - *Groupes par utilisateur* : statut de l'utilisateur sélectionné ;
  - *Propriétaires de groupes / DL* : statut de chaque propriétaire ;
  - *Utilisateurs & licences* : colonne existante renommée « Statut du compte » pour homogénéité.
- Statut retrouvé dans la liste des comptes déjà chargée par l'application (par identifiant, puis UPN, puis adresse mail) : aucun appel Graph supplémentaire, aucune nouvelle permission.
- Le message de fin de génération indique le nombre de comptes désactivés, et pour les propriétaires le nombre de groupes dont **tous** les propriétaires sont désactivés.

---

## [1.34.0] — 2026-11-17

### Nouvelle fonctionnalité v1.34.0 — Écran Copilot (Microsoft 365 Copilot + Copilot Cowork)

- **Nouvel écran « Copilot »** (menu, après Licences), deux onglets.
- **Microsoft 365 Copilot** (automatique, rapport Graph v1.0 `/copilot/reports/getMicrosoft365CopilotUsageUserDetail`, CSV version 2, permission `Reports.Read.All` déjà accordée) :
  - période 7 / 28 / 90 / 180 jours, date de fraîcheur Microsoft (latence ~48 h) ;
  - synthèse : licences attribuées / achetées, utilisateurs actifs et taux d'adoption, **licences à réaffecter** (aucune activité sur la période), prompts envoyés, jours d'usage moyens ;
  - jauge par SKU Copilot (détection `isCopilotSku`, hors Copilot Studio) ;
  - barres « utilisateurs actifs par application » (Copilot Chat, Teams, Word, Excel, PowerPoint, Outlook, OneNote, Loop, Edge, App Microsoft 365) ;
  - tableau par utilisateur (statut Actif / Inactif / Jamais utilisé / Sans licence, dernière activité, jours d'usage, prompts, applications), filtres, tri, export Excel ;
  - rapprochement annuaire par UPN (service, compte désactivé) ; rapport anonymisé détecté et signalé.
- **Copilot Cowork** : Microsoft ne publie **aucune API** (ni Graph ni PowerShell) pour Cowork ni pour la consommation de Copilot Credits — seul l'export CSV du centre d'administration (Copilot → Cowork → Utilisation → Exporter) existe. L'onglet permet :
  - l'**import du CSV** (colonnes reconnues par mots-clés EN/FR, séparateur `,` ou `;`, dates US ou FR détectées), conservé en base (table `cowork_usage_imports`) et visible par tous les admins ;
  - l'historique des imports, suppression avec confirmation ;
  - synthèse (utilisateurs actifs, tâches, tâches par utilisateur, jours actifs), top 10 utilisateurs, répartition tâches lancées / planifiées, tableau triable enrichi du service, export Excel.
- **Audit** : `COWORK_USAGE_IMPORT`, `COWORK_USAGE_DELETE`.
- Noms lisibles ajoutés pour `BUSINESS_PREMIUM_AND_MICROSOFT_365_COPILOT_FOR_BUSINESS` et `MICROSOFT_365_COPILOT_FOR_BUSINESS`.
- Parseur CSV mutualisé (`src/lib/csv-parse.ts`, détection du séparateur et de l'ordre des dates), utilisé aussi par les rapports de stockage.
- **Base de données** : nouvelle table, créée automatiquement par le conteneur `migrate` (`prisma db push`).

---

## [1.33.0] — 2026-11-17

### Nouvelle fonctionnalité v1.33.0 — Copie des accès (groupes + boîtes partagées) d'un utilisateur vers un autre

- **Fiche utilisateur, bouton « Copier vers… »** dans chacun des deux onglets, chacun limité à son périmètre :
  - onglet **Groupes** → copie des appartenances directes aux groupes (rôle membre) ;
  - onglet **Boîtes partagées** → copie des délégations directes (Accès complet, Envoyer en tant que, Envoyer de la part de).

  Même parcours en 3 étapes :
  1. **Choix de la cible** (recherche par nom / UPN).
  2. **Aperçu et confirmation** :
     - *Groupes* : *à ajouter* (coché par défaut, décochable), *déjà attribué*, ou *non copiable* (groupe dynamique, groupe synchronisé depuis l'AD on-premise). Les listes Exchange sont signalées.
     - *Boîtes partagées* : une ligne par boîte avec ses délégations ; celles déjà détenues par la cible sont marquées ✓ et ne sont pas réappliquées.
  3. **Rapport final** : Ajouté / Déjà membre / Ignoré / Erreur, avec motif ; export Excel ; bouton **« Annuler la copie »** (avec confirmation) qui retire uniquement les accès ajoutés par la copie.
- **Fiche utilisateur, nouvel onglet « Boîtes partagées »** (après Groupes) : boîtes sur lesquelles l'utilisateur a une délégation directe, avec le type de délégation ; export Excel et bouton « Copier vers… ». Chargé à l'ouverture de l'onglet (scan Exchange), réservé aux admins Exchange (avertissement sinon).
- **API** :
  - `POST /api/users/[id]/groups/copy` (`{ targetUserId, groupIds? }`) : recalcule côté serveur les appartenances de la cible, n'ajoute jamais un groupe déjà attribué, traite les listes de distribution via le pont Exchange (sans rôle Exchange : groupe « Ignoré », le reste continue).
  - `GET /api/users/[id]/shared-mailboxes` : boîtes partagées de l'utilisateur (garde `isExchangeAdmin`).
  - `POST /api/users/[id]/shared-mailboxes/copy` (`{ targetUserId, mailboxes? }`) : copie délégation par délégation, saute celles déjà détenues par la cible.
- **Pont Exchange** : nouvel endpoint `GET /mailbox/user-access?users=<upn>[,<upn>][&refresh=1]` adossé à un **index des délégations** (`ExoHelpers.psm1`). Exchange n'ayant pas de recherche inverse « boîtes où X a l'accès complet », il faut lire chaque boîte partagée : l'index est construit **par tranches de ~8 s** (chaque appel fait avancer la construction et renvoie `done`/`total`), ce qui évite de bloquer le pont mono-thread et de dépasser le timeout HTTP. Une fois prêt, il sert **tous les utilisateurs instantanément** pendant 30 min, puis est reconstruit en arrière-plan en continuant de servir les données précédentes. Les délégations posées par le pont (`POST /mailbox/permissions`) mettent l'index à jour sans rescan. Les trois types (FullAccess, SendAs, SendOnBehalf) sont indexés — `Get-EXORecipientPermission -Trustee` seul est refusé par Exchange (Identity requise), SendAs est donc lu boîte par boîte. Mesuré sur le tenant : 77 boîtes analysées en ~80 s, puis lecture en ~1,5 s. Les délégations héritées d'un groupe ne sont pas remontées. **Nécessite de reconstruire le conteneur exo-bridge.**
- **Interface** : barre de progression pendant la première analyse (onglet et fenêtre de copie), date de l'analyse et bouton **« Actualiser »** dans l'onglet Boîtes partagées.
- **Audit** : une entrée par ajout — `GROUP_MEMBER_ADD` / `DL_MEMBER_ADD` / `MAILBOX_PERMISSION_ADD` (annulables individuellement depuis le journal, `copiedFromId` dans le payload) — plus une entrée récapitulative par type : `USER_GROUPS_COPY` (« Copie groupes ») et `USER_MAILBOX_ACCESS_COPY` (« Copie boîtes partagées »).
- `listUserMemberOf` remonte désormais `onPremisesSyncEnabled`.

---

## [1.32.0] — 2026-10-15

### Nouvelle fonctionnalité v1.32.0 — Écran Redirections mail

- **Écran « Redirections mail »** (entrée de menu sous « Boîtes partagées ») : on choisit un compte (recherche avec suggestions) et on obtient :
  - **Depuis ce compte** : transfert configuré sur la boîte (`ForwardingAddress` vers un destinataire de l'annuaire, `ForwardingSmtpAddress` vers une adresse libre potentiellement externe), avec indication « copie conservée / sans copie locale » ; règles de boîte de réception qui transfèrent, transfèrent en pièce jointe ou redirigent (active / désactivée).
  - **Vers ce compte** : boîtes dont le transfert pointe vers ce compte. **Analyse complète** optionnelle des règles de boîte de toutes les autres boîtes (utilisateurs + partagées) qui ciblent ce compte — lente sur gros tenant.
  - **Règles de flux Exchange** qui redirigent / copient vers ce compte, ou dont l'expéditeur / le destinataire est ce compte.
- Export Excel (une ligne par redirection : sens, mécanisme, source, cible, règle, état, copie conservée), lien direct `?account=`.
- Nouvel endpoint pont `GET /mailbox/forwarding?mailbox=&scanRules=1`, route `/api/mailboxes/forwarding`. **Lecture seule** (pas de journalisation), garde `isExchangeAdmin`, **aucune nouvelle permission**. Nécessite de reconstruire le conteneur `exo-bridge`.

---

## [1.31.0] — 2026-08-25

### Nouvelle fonctionnalité v1.31.0 — Onglet Rapports (exports configurables)

- **Écran « Rapports »** (entrée de menu dédiée) : générateur d'exports Excel personnalisés. On choisit un rapport dans un catalogue, on configure la portée, et on génère un classeur **avec une feuille consolidée + une feuille par entité** sélectionnée.
- **5 rapports** au catalogue :
  - **Membres de listes de distribution** — sélection multiple de DL → tous leurs membres (utilisateurs, contacts de messagerie, groupes imbriqués), avec UPN enrichi.
  - **Membres de groupes** — sélection multiple de groupes Microsoft 365 / Sécurité → tous leurs membres.
  - **Groupes par utilisateur** — sélection multiple d'utilisateurs → tous les groupes dont ils sont membres.
  - **Propriétaires de groupes / DL** — tous les groupes et listes de distribution avec leurs propriétaires (met en évidence ceux **sans propriétaire**).
  - **Utilisateurs & licences** — tous les comptes avec type de compte, statut, département, fonction et licences assignées (noms conviviaux).
- Sélecteur multi-entités avec recherche, « tout sélectionner (filtré) », compteur.
- **Lecture seule** (aucune mutation, pas de journalisation), **aucune nouvelle permission Graph** (membres / propriétaires / licences déjà couverts) — pas de reconnexion nécessaire.
- Nouveau helper `listGroupMembersDetailed` (tous types de membres), routes `/api/reports/members`, `/api/reports/owners` (via `$batch`), `/api/reports/user-groups`.

---

## [1.30.1] — 2026-08-17

### Amélioration v1.30.1 — Export des groupes d'un utilisateur

- **Fiche utilisateur, onglet Groupes** : bouton **« Exporter »** (Excel `.xlsx`) qui exporte la **liste complète** des groupes de l'utilisateur (Nom, Type, Description, adresse mail, ID). La liste s'appuie sur `graphFetchAll` (`$top=999`), donc aucune troncature même au-delà de 100 groupes. Bouton désactivé si aucun groupe.

---

## [1.30.0] — 2026-07-31

### Nouvelle fonctionnalité v1.30.0 — Postes de travail (suppression multi-consoles)

- **Écran « Postes de travail »** (entrée de menu dédiée) : vue **unifiée** des machines corrélées à travers **Entra ID**, **Intune** et **Autopilot**. La corrélation se fait par identifiant d'appareil Azure AD puis par numéro de série, pour dédupliquer une même machine présente dans plusieurs référentiels. Colonnes Machine (n° de série, conformité), OS, Propriétaire, Présence (badges par source), Dernière activité. Recherche et export Excel.
- **« Supprimer partout »** : un seul clic (avec confirmation listant les référentiels concernés) supprime la machine **de toutes les sources où elle existe** — plus besoin d'aller dans plusieurs consoles. Opération **irréversible** (aucun rollback), **journalisée** (`DEVICE_DELETE`), avec remontée du résultat par source (succès / échec). Ne touche pas l'AD on-premise pour les postes hybrides (hors portée Graph).
- **Badge « Propriétaire désactivé »** : le propriétaire (utilisateur principal Intune) est croisé avec l'annuaire (`accountEnabled`) — un badge rouge signale les postes rattachés à un compte désactivé (ancien collaborateur). Statut exporté dans l'Excel.
- **Tri par colonne** (Machine, OS, Propriétaire, Présence, Dernière activité) et **surbrillance des noms en doublon** (case à cocher) pour repérer les machines homonymes.
- Dégradation propre : une source dont la permission n'est pas accordée apparaît « ✗ » et est simplement ignorée (les autres continuent de fonctionner).
- Nouvelles permissions Graph déléguées requises (+ consentement admin, reconnexion) : `Device.ReadWrite.All`, `DeviceManagementManagedDevices.ReadWrite.All`, `DeviceManagementServiceConfig.ReadWrite.All`.
- Nouveau service `src/services/graph/devices.ts`, routes `/api/devices` (corrélation) et `/api/devices/delete` (suppression multi-sources + audit).

---

## [1.29.2] — 2026-07-31

### Corrections v1.29.2

- **Listes tronquées à 100** : plusieurs collections Graph ne récupéraient qu'une page (défaut ~100), coupant les résultats — membres d'un groupe, propriétaires, sous-groupes / groupes parents (arborescence), groupes d'un utilisateur (memberOf) et groupes possédés. Passées en `graphFetchAll` (suivi de `@odata.nextLink`, `$top=999`) → toutes les entrées sont désormais renvoyées.
- Alignement des badges de version de la page de connexion et de l'écran Administration (restés à 1.27.0).

---

## [1.29.1] — 2026-07-30

### Correctif v1.29.1 — Journaux de connexion : écran vide

- `/auditLogs/signIns` renvoyait systématiquement une erreur 400 (« Could not find a property named `authenticationRequirement` ») sur certains tenants, faisant échouer toute la requête sans qu'aucun message ne s'affiche (la page ne gérait pas l'état d'erreur de la requête). Corrigé : `$select` explicite retiré (dépendait d'un champ non reconnu par Graph sur ce tenant) et ajout d'une bannière d'erreur sur l'écran, cohérente avec les autres écrans de l'application.

## [1.29.0] — 2026-07-30

### Nouvelle fonctionnalité v1.29.0 — Journaux de connexion

- **Écran « Journaux de connexion »** (entrée de menu dédiée) : analyse des connexions Entra ID du tenant sur 24h ou 7 jours (`/auditLogs/signIns`, permission `AuditLog.Read.All` déjà utilisée par le journal individuel de la fiche utilisateur — aucune nouvelle permission). Tuiles de synthèse (total, % succès, % MFA, % authentification legacy), timeline succès/échec par heure ou jour, top applications/pays/IP/motifs d'échec, tableau détaillé des 100 événements les plus récents avec export Excel et pagination.
- Volumétrie maîtrisée : analyse plafonnée à 2000 événements récupérés (Graph ne permet pas d'agréger côté serveur) — un badge explicite l'indique si la période demandée dépasse ce plafond, jamais de troncature silencieuse.
- Nouveau service `src/services/graph/signins.ts` (`listTenantSignIns`, `computeSignInStats`), route `/api/security/sign-ins`.

## [1.28.3] — 2026-07-30

### Amélioration v1.28.3 — Détails Accès conditionnel

- **Stratégies d'accès conditionnel** : les utilisateurs/groupes inclus-exclus sont désormais résolus par nom (best-effort, résolution par lot via `/$batch`) au lieu d'un simple décompte, de même que les applications ciblées et les emplacements nommés. Chaque ligne se déplie pour afficher le détail complet : plateformes, types de client, emplacements, niveaux de risque (connexion/utilisateur) et contrôles de session (fréquence de connexion, navigateur persistant, restrictions applicatives, Cloud App Security). Export Excel enrichi avec toutes ces colonnes.
- **Connexions à risque** : ajout du motif détaillé de détection (`riskDetail`, ex. « connexion confirmée compromise par un admin ») en complément du type d'événement.

## [1.28.2] — 2026-07-30

### Amélioration v1.28.2 — Diagnostic licence sur l'écran Connexions à risque

- La bannière « indisponible » de l'écran Connexions à risque affiche désormais si le tenant dispose déjà d'une licence incluant **Entra ID P2** (détection via le service plan `AAD_PREMIUM_P2` dans `/subscribedSkus`, y compris quand il est intégré à un bundle comme EMS E5 ou Microsoft 365 E5) — et sinon la liste des licences actuellement actives sur le tenant, pour aider à diagnostiquer si le blocage vient de la licence ou du consentement `IdentityRiskEvent.Read.All`.

## [1.28.1] — 2026-07-30

### Amélioration v1.28.1 — Menu utilisateur

- **Menu déroulant utilisateur** (clic sur le nom/email en haut de la sidebar) : regroupe Administration, Accessibilité, Thème, Couleur d'accent et Déconnexion — retirés de la liste de navigation principale et du bloc fixe en bas de sidebar. Sidebar principale recentrée sur les écrans métier.

## [1.28.0] — 2026-07-30

### Nouvelle fonctionnalité v1.28.0 — Accès conditionnel & connexions à risque

- **Écran « Accès conditionnel »** (entrée de menu dédiée) : stratégies d'accès conditionnel du tenant (nom, état, contrôles d'octroi, périmètre inclus/exclus, dernière modification) et connexions à risque Identity Protection (niveau, type de détection, IP, localisation, date). Deux nouveaux scopes `Policy.Read.All` et `IdentityRiskEvent.Read.All` (optionnels, dégradation propre si consentement/licence P2 absents). Endpoints `/api/security/conditional-access-policies` et `/api/security/risky-sign-ins`. Export Excel sur les deux sections.

### Amélioration v1.28.0 — Pagination d'affichage

- **Pagination des tableaux** (Utilisateurs, Groupes, Accès conditionnel) : composant réutilisable `Pagination` + hook `usePagination`, taille de page configurable (25/50/100/250, persistée pour l'écran Utilisateurs). Recherche, tri, filtres, sélection multiple et exports continuent de porter sur tout le jeu de données filtré — seul le rendu du tableau est paginé, pour rester fluide sur les tenants à grand nombre de comptes.

---

## [1.27.0] — 2026-07-02

### Nouvelle fonctionnalité v1.27.0 — Exports Excel

- **Passage des exports CSV en `.xlsx`** (via `exceljs`, chargé à la demande) : en-têtes en gras, filtres automatiques, colonnes dimensionnées.
- **Tableau de bord** : bouton global « Tout exporter (Excel) » (classeur multi-onglets : Synthèse, Anomalies, Licences, Groupes sans propriétaire, Propriétaires désactivés, Groupes vides, Secrets/certificats, Utilisateurs inactifs, Invités inactifs, Licences en conflit, Historique) **+ un export par cadre** (icône dans chaque en-tête), avec colonnes enrichies (type de compte, statut, nb licences, invité…).
- **Exports sur tous les écrans en liste** : Utilisateurs, Groupes, Licences, Boîtes partagées, Stockage (par onglet), Sites SharePoint (avec paramètres), Comptes supprimés, Délégations orphelines, Secrets & certificats, Utilisateurs/Invités inactifs, Historique. Chaque export respecte les filtres/tri en cours.
- Nouveau composant réutilisable `ExportButton` + helper `src/lib/xlsx.ts` ; dépendance `exceljs` ajoutée.

---

## [1.26.0] — 2026-07-02

### Nouvelle fonctionnalité v1.26.0

- **Écran « Sites SharePoint »** (entrée de menu dédiée) : tableau triable des sites — volumes (espace, fichiers, fichiers actifs), activité (pages vues, pages visitées, dernière activité), type de site. Données issues du rapport d'utilisation Microsoft 365 (aucune permission supplémentaire).
- **Info-bulle de paramétrage par site** : partage externe (badge coloré selon le risque), verrou, étiquette de confidentialité, quota configuré + usage, modèle, hub, connexion à un Groupe M365, accès conditionnel, scripts personnalisés. Source : `Get-PnPTenantSite` (PnP PowerShell) en app-only via le pont, en un seul appel.
  - Prérequis : module PnP.PowerShell ajouté au pont + permission **Application `Sites.FullControl.All` sous la ressource SharePoint** (distincte de Graph) + consentement admin. Variable `SPO_ADMIN_URL` optionnelle (déduite de `EXO_ORG`). Best-effort : sans la permission, l'écran fonctionne sans la colonne Paramètres.

---

## [1.25.0] — 2026-07-02

### Nouvelle fonctionnalité v1.25.0

- **Écran « Comptes supprimés »** (corbeille Azure AD) : nouvelle entrée de menu listant les comptes supprimés depuis moins de 30 jours (avant purge définitive) — nom, UPN, **SID**, date de suppression, jours restants avant purge (alerte ≤ 5 j). Recherche par nom/UPN/SID. Complète l'identification des délégations orphelines. Endpoint `/api/directory/deleted-users` (best-effort, `Directory.Read`).
- Cross-liens entre « Comptes supprimés » et « Délégations orphelines ».

### Retrait v1.25.0

- Suppression de la vue consolidée par SID sur le rapport de délégations orphelines (peu utile : les comptes concernés étant généralement purgés, elle n'affichait que « Compte supprimé (inconnu) »).

---

## [1.24.0] — 2026-07-02

### Nouvelle fonctionnalité v1.24.0

- **Délégations orphelines** : détection des permissions de boîtes partagées (accès complet, envoyer en tant que / de la part de) détenues par un **compte supprimé** encore référencé (SID non résolu dans Exchange).
  - **Panneau de délégations** : les SID orphelins s'affichent avec un badge « Compte supprimé » + le nom retrouvé via la corbeille Azure AD (`deletedItems`, best-effort < 30 j) + date de suppression, au lieu du SID brut.
  - **Rapport global** (`/dashboard/orphan-delegations`, accessible depuis l'en-tête Boîtes partagées) : scan de toutes les boîtes partagées en **un seul appel pont** (cmdlets EXO rapides, filtrage direct des SID) avec **nettoyage en un clic** par ligne.
  - Nouvel endpoint pont `/mailbox/orphan-delegations` ; timeout de requête Pode relevé à 15 min (`exo-bridge/server.psd1`) pour les gros volumes.
  - Aucune nouvelle permission (récupération des noms couverte par `Directory.ReadWrite.All`).

---

## [1.23.1] — 2026-07-02

### Améliorations v1.23.1

- **Stockage / SharePoint — noms de sites fiables** : résolution des vrais noms et URLs via `/sites/getAllSites` en **app-only** (client-credentials sur l'app registration existante). Le rapport Graph renvoyant une URL vide chez certains tenants et `/sites/getAllSites` n'étant pas accessible en délégué (403), c'est la seule voie fiable — elle donne exactement les noms du portail d'administration SharePoint (y compris sites renommés et sites autonomes).
  - Nouvelle permission requise : **Application** `Sites.Read.All` (+ consentement admin). Best-effort : sans elle, on retombe sur le nom dérivé (URL ou groupe de propriétaires).
  - Retrait du scope **délégué** `Sites.Read.All` (devenu inutile).
  - Badge de type de site clarifié : « Groupe M365 » (au lieu de « Teams / Groupe »), le rapport ne permettant pas de savoir si un Team existe réellement.
- Nouveau helper `src/lib/graph-app.ts` (jeton Graph app-only, mis en cache).

---

## [1.23.0] — 2026-07-02

### Nouvelles fonctionnalités v1.23.0

- **Page Stockage** : visualisation de l'espace occupé pour OneDrive, Exchange et SharePoint (rapports d'utilisation Microsoft 365, latence ~1-2 j). Nouvelle entrée de menu « Stockage ».
  - **OneDrive / Exchange** : barre utilisé / quota par entité + synthèse (total utilisé, quota total, nb ≥ 90 %).
  - **Exchange** : le quota réel (ProhibitSendReceiveQuota) est récupéré via le pont Exchange (`Get-EXOMailbox` en un seul appel), car le rapport Graph renvoie souvent un quota par défaut erroné (50 Go). Dégradation propre si le pont est indisponible.
  - **SharePoint** : part de chaque site dans l'espace total consommé (le quota 25 To/site par défaut n'est pas significatif). Badge de type de site (Teams / Groupe, Canal Teams, Communication, SharePoint seul) d'après `Root Web Template`. Nom de site dérivé de l'URL ou du groupe de propriétaires ; résolution best-effort du vrai nom des sites autonomes via `/sites/{siteId}`.
  - Permissions requises : `Reports.Read.All` (données) et, optionnellement, `Sites.Read.All` (résolution des noms de sites autonomes). Dégradation explicite si absentes.
- **Groupes à propriétaire désactivé** : détection group-centric des groupes dont un propriétaire est un compte désactivé. Nouvelle page dédiée `/dashboard/disabled-owners` (clic → réattribution de la propriété) + carte de synthèse sur le tableau de bord avec lien « Voir tout ».

### Notes techniques v1.23.0

- Scopes Graph ajoutés : `Reports.Read.All`, `Sites.Read.All` (nécessitent consentement admin + reconnexion).
- Nouveau helper `graphFetchCsv` (les rapports d'utilisation ne sont disponibles qu'en CSV), utilitaires `formatBytes` / `usagePercent`, endpoint pont `/mailbox-quotas`.

---

## [1.22.7] — 2026-07-02

### Sécurité v1.22.7 (findings d'audit Moyens M2, M5, M7)

- **M2 — Rôle « Directory Readers » retiré** des rôles Azure AD autorisés : un compte en lecture seule n'ouvre plus l'accès à tout le périmètre de lecture de l'outil.
- **M5 — `exo-bridge` en utilisateur non privilégié** : ajout d'un `USER` dédié (uid 10001) dans le Dockerfile — une RCE éventuelle n'obtient plus root alors que le conteneur monte le certificat app-only Exchange.
- **M7 — Secret TOTP chiffré au repos** : nouveau `src/lib/crypto.ts` (AES-256-GCM), le `totpSecret` est chiffré en base (clé `TOTP_ENCRYPTION_KEY`, sinon `NEXTAUTH_SECRET`). Rétro-compatible : un secret en clair existant reste lisible et sera ré-écrit chiffré à la prochaine configuration.

---

## [1.22.6] — 2026-07-02

### Sécurité v1.22.6 (findings d'audit Faibles — lot complet B1→B9)

- **B1 — Confinement admin local côté serveur** : nouveau `src/middleware.ts` qui redirige un compte `local` vers /dashboard/admin (non contournable, en plus de la redirection client existante).
- **B2 — `GET /api/admin/local-admin`** : un compte local ne voit plus que son propre compte (plus d'énumération de tous les comptes) ; liste complète réservée aux admins SSO.
- **B3 — Anti-énumération par timing** : comparaison bcrypt factice à coût constant quand l'identifiant local n'existe pas.
- **B4 — `encodeURIComponent`** appliqué à tous les segments d'identifiant interpolés dans les URL Graph (`users`, `groups`, `roles`, `licenses`).
- **B5 — Cookie de session** : `SameSite=Lax` + `HttpOnly` + `Secure` (prod) déclarés explicitement (protection CSRF documentée).
- **B6 — Écriture d'audit** : `POST /api/audit` valide le payload (objets bornés, garde-fou de taille) — plus d'injection de contenu volumineux.
- **B7 — Pont Exchange** : comparaison du secret à temps constant (SHA-256 + XOR) et route `/health` ne divulgue plus le domaine tenant.
- **B8 — Compte admin local** : mot de passe minimum porté à 12 caractères, coût bcrypt porté à 12.
- **B9 — Logs `graphFetch`** : ne loggue plus le corps d'erreur complet (PII possible), seulement le code d'erreur Graph.

---

## [1.22.5] — 2026-07-02

### Sécurité v1.22.5 (findings d'audit Moyens — lot « quick wins »)

- **M1 — 2FA `setup` durci** : re-provisionner une 2FA déjà active exige désormais un code TOTP courant valide (empêche une session volée de la neutraliser silencieusement) et l'action est journalisée.
- **M6 — Injection de formule CSV** : nouveau helper `src/lib/csv.ts` (`csvCell`) qui neutralise les préfixes `= + - @` (tab/CR) ; appliqué aux exports Historique et Connexions.
- **M3 — Injection OData** : nouveau helper `escapeODataString` (doublage des apostrophes) appliqué aux `$filter` de `listUserSignInLogs` et `getObjectCreator`.
- **M4 — Validation Zod** : schémas ajoutés sur les routes `users/[id]/roles` (roleId en UUID), `users/[id]/mailbox-settings`, `users/[id]/teams-presence` (≤ 280) et `users/[id]` PATCH.
- **M8 — PostgreSQL** : suppression du fallback `changeme` dans `docker-compose.yml` (échec explicite si `POSTGRES_PASSWORD` non défini).

---

## [1.22.4] — 2026-07-02

### Sécurité v1.22.4 (findings d'audit Élevés)

- **En-têtes de sécurité (E2)** : `next.config.ts` ajoute sur toutes les réponses `X-Frame-Options: DENY` + CSP `frame-ancestors 'none'` (anti-clickjacking), `X-Content-Type-Options: nosniff`, `Referrer-Policy` et `Permissions-Policy`. HSTS ajouté en commentaire dans le `Caddyfile` (à n'activer qu'avec un certificat publiquement reconnu — inopérant/bloquant avec `tls internal`).
- **Rotation des secrets (E1)** : nouveau `docs/Rotation-secrets.md` (procédure par secret + impacts), `.env.example` durci (plus de `changeme`). La rotation des secrets réels reste une opération manuelle côté exploitant.

---

## [1.22.3] — 2026-07-02

### Correctif critique v1.22.3

- **Connexion SSO cassée (boucle `invalid_client` / AADSTS650053)** : le scope `Presence.ReadWrite.All` ajouté en 1.22.2 **n'existe pas** sur Microsoft Graph → Azure rejetait toute la demande de jeton, rendant la connexion impossible. Scope retiré. Microsoft Graph ne propose aucune permission déléguée pour définir la présence/statut Teams d'un *autre* utilisateur (`Presence.ReadWrite` ne couvre que le compte connecté) : la fonctionnalité « statut Teams » pour un tiers reste donc inopérante, et le message d'erreur ainsi que le README ont été corrigés en conséquence.
- Scopes conservés (valides) : `AuditLog.Read.All`, `Application.Read.All`.

---

## [1.22.2] — 2026-07-02

### Fonctionnalités réactivées v1.22.2

- **Scopes Graph complétés** : ajout de `AuditLog.Read.All`, `Presence.ReadWrite.All` et `Application.Read.All` aux permissions demandées à la connexion. Sans elles (non demandées auparavant), les écrans Connexions, « créé par », statut Teams et expiration des secrets/certificats restaient inertes. **Nécessite le consentement admin Azure + une reconnexion.**

### Dégradation explicite v1.22.2

- **« Créé par »** ne se dégrade plus silencieusement : distinction entre permission `AuditLog.Read.All` manquante (indice explicite dans la fiche) et objet trop ancien (journaux d'audit ~30 j, vide normal).
- **Connexions** : l'encart « permission manquante » ne s'affiche que sur un vrai 403 ; les autres erreurs affichent un message d'erreur réel.
- **Expiration secrets/certificats** : message nommant explicitement la permission `Application.Read.All`.

### Documentation v1.22.2

- **Rapport d'audit de sécurité** : nouveau `docs/Audit-Securite.md` (audit en lecture seule, 2 Élevées / 9 Moyennes / 9 Faibles, plan de remédiation priorisé).
- **README** : section Permissions API complétée et corrigée (requises vs optionnelles + note sur le lien consentement/scope), variables d'environnement `EXO_*` ajoutées, tableau des services Docker mis à jour (caddy, exo-bridge).

---

## [1.22.1] — 2026-07-02

### Corrections v1.22.1

- **Panneaux latéraux réellement élargis** : la classe de base du composant `Sheet` (`data-[side=right]:sm:max-w-sm`, sélecteur d'attribut plus spécifique) écrasait la largeur personnalisée — les panneaux restaient à 384 px. Correction avec le même préfixe `data-[side=right]:sm:max-w-2xl` (672 px) sur les 4 panneaux (fiche utilisateur, licences, groupes, boîtes partagées).
- **Badge MFA fonctionnel** : ajout du scope `UserAuthenticationMethod.Read.All` aux permissions demandées à la connexion SSO. Le consentement Azure seul ne suffisait pas — le jeton délégué ne portait pas la permission tant qu'elle n'était pas demandée. **Nécessite une reconnexion** pour rafraîchir le jeton.

---

## [1.22.0] — 2026-07-02

### Nouvelles fonctionnalités v1.22.0

- **2FA (TOTP) pour les comptes admin locaux** : activation self-service depuis Administration (QR code + clé manuelle, compatible Microsoft/Google Authenticator, Authy). Le code à usage unique est exigé à la connexion locale quand la 2FA est active, la désactivation requiert un code valide. Statut « 2FA » visible sur les comptes côté SSO. Vérification côté serveur via `otplib` (fenêtre ±1), échecs comptés dans l'anti-brute-force.
- **Statut MFA par utilisateur** : badge **MFA actif / MFA absent** dans la fiche utilisateur, avec le détail des méthodes en infobulle (Authenticator, téléphone, FIDO2, OATH, Windows Hello…). Best-effort : dégrade proprement si le scope `UserAuthenticationMethod.Read.All` n'est pas consenti (aucun blocage de connexion).

### Améliorations v1.22.0

- **Mode sombre — polish** : variantes `dark:` sur toutes les boîtes d'alerte (`bg-*-50`, bordures, textes rouge/ambre/vert) et les gris Tailwind. Le rendu clair reste inchangé.
- **Chenillard généralisé** : le loader animé remplace les skeletons sur les listes Utilisateurs, Groupes et Licences.
- **Panneaux latéraux élargis** : fiches utilisateur/licences (`max-w-2xl`) et groupes/boîtes partagées (640 px) pour plus de confort de lecture.
- **Export PDF du tableau de bord** : l'impression prend désormais en compte toute la page (correction des conteneurs `h-screen`/`overflow-hidden` qui tronquaient à une page) et conserve les couleurs des cartes/badges.

### Notes techniques v1.22.0

- Schéma `LocalAdmin` : nouveaux champs `totpSecret` / `totpEnabled` (appliqués au démarrage via `prisma db push`).
- Dépendances ajoutées : `otplib`, `qrcode` (+ `@types/qrcode`).

---

## [1.21.2] — 2026-06-21

### Améliorations v1.21.2

- **Onglet Connexions (fiche utilisateur)** : chenillard pendant le chargement (au lieu du skeleton) + note explicative sur la source (journal détaillé `/auditLogs/signIns` ~30 j interactif, distinct du résumé `signInActivity` utilisé par les listes) et message « vide » plus clair.

---

## [1.21.1] — 2026-06-21

### Améliorations v1.21.1

- **Invités inactifs** : page dédiée `/dashboard/inactive-guests` (avec lien « Voir tout » depuis le tableau de bord) et affichage de l'ancienneté du compte (« créé il y a X »).
- **Chenillard** : le loader animé s'affiche désormais dans les zones de chargement lentes (boîtes partagées, secrets & certificats, utilisateurs et invités inactifs), pas seulement l'arborescence.

---

## [1.21.0] — 2026-06-21

### Nouvelles fonctionnalités v1.21.0

- **Mode sombre** : bascule Clair / Sombre / Système (next-themes) dans la sidebar. Migration des couleurs de contenu codées en dur vers les tokens CSS (`bg-muted`, `bg-card`, `text-foreground`…). Les zones volontairement sombres (sidebar, en-têtes, page de connexion) sont préservées.

### Notes v1.21.0

- Premier pass : certaines boîtes d'alerte (`bg-*-50`) et gris Tailwind restent clairs en mode sombre — polish à venir.

---

## [1.20.0] — 2026-06-21

### Nouvelles fonctionnalités v1.20.0

- **Rate-limiting de la connexion locale** : 5 échecs consécutifs → verrouillage du compte 15 min (`failedAttempts` / `lockedUntil`), réinitialisé à la connexion réussie. Anti-brute-force.
- **Invités inactifs** : section tableau de bord des comptes invités sans connexion depuis > 90 j. Endpoint `/api/anomalies/inactive-guests` (best-effort Entra Premium).
- **Licences en conflit** : détection des licences assignées à la fois en direct et via un groupe. Endpoint `/api/anomalies/license-conflicts`.
- **Export PDF** : bouton d'impression du tableau de bord (masque la navigation via CSS `@media print`).

### Corrections v1.20.0

- **Arborescence** : le chenillard de chargement reste affiché pendant tout le chargement des données (plus de zone figée).

---

## [1.19.0] — 2026-06-20

### Nouvelles fonctionnalités v1.19.0

- **Comptes administrateurs locaux multiples** : création de plusieurs comptes (ou réinitialisation du mot de passe d'un identifiant existant), liste avec date de création, suppression unitaire et « supprimer tous ». Endpoints `POST` (upsert) / `DELETE` (`?id=` ou `?all=true`), audit `LOCAL_ADMIN_DELETE`.
- **Thème — couleur d'accent** : sélecteur de couleur d'accent dans la sidebar (Rose, Bleu, Violet, Vert, Ambre, Ardoise), persistant, appliqué globalement. La couleur d'accent codée en dur (`#D8346E`) a été migrée vers le token CSS `primary` dans toute l'interface, la rendant thématisable.

### Notes v1.19.0

- **Fondation mode sombre** : le système de tokens CSS et le bloc `.dark` existent déjà dans `globals.css`. La bascule clair/sombre viendra dans un pass dédié (migration contextuelle des fonds/textes encore codés en dur : `#01031B`, `#F5F5FA`, `bg-white`).

---

## [1.18.0] — 2026-06-20

### Nouvelles fonctionnalités v1.18.0

- **Compte administrateur local** : accès de secours (provider credentials NextAuth, table Prisma `LocalAdmin`, hash bcrypt) **sans aucun accès Graph**, confiné à l'onglet Administration (sidebar réduite + redirection). Création/remplacement par un admin SSO depuis Administration. Connexion via « accès de secours » sur la page de login. Audit `LOCAL_ADMIN_SET`.
- **Utilisateurs inactifs & licences gaspillées** : section « Optimisation des licences » (dashboard) + page dédiée `/dashboard/inactive-users` (comptes licenciés sans connexion > 90 j, ancienneté du compte). Estimation des licences récupérables (désactivés + inactifs). Basé sur `signInActivity` (best-effort, Entra Premium).
- **Secrets & certificats** : page `/dashboard/credentials` (tous les identifiants d'app registrations) + alerte dashboard + carte Administration pour ce qui expire ≤ 30 j. Endpoint `/api/security/expiring-credentials`.
- **Santé du pont Exchange** : carte d'état (joignable / connexion EXO) dans Administration. Endpoint `/api/exchange/health`.
- **Alerte groupes vides** (M365 / Sécurité sans membre) sur le dashboard.
- **Actions groupées** (liste utilisateurs) : sélection multiple → retrait des licences / offboarding en masse (option boîte partagée), barre de progression.
- **Export CSV des anomalies** (dashboard).
- **Config SSO Azure AD** (lecture) dans Administration. Endpoint `/api/config/sso`.
- **Chenillard de chargement** (loader animé) + écran de navigation.
- **Base de tests** : vitest + MSW (logique pure, couche Graph pagination/throttling/`$batch`, route API). `npm test`.

### Corrections / robustesse v1.18.0

- **Rétro** : pagination `@odata.nextLink` et retry throttling (429/503) déjà en place ; ajout de l'ancienneté du compte dans l'optimisation des licences.

---

## [1.17.0] — 2026-06-19

### Nouvelles fonctionnalités v1.17.0

- **Arborescence — membres utilisateurs** : nouvelle case « Afficher les membres utilisateurs » (décochée par défaut). Une fois cochée, l'expansion d'un groupe affiche aussi ses utilisateurs membres, avec un badge **Propriétaire** pour les owners. Chargement paresseux (membres + propriétaires) à l'expansion, actif en sens « Contient ».

---

## [1.16.1] — 2026-06-19

### Nouvelles fonctionnalités v1.16.1

- **Infos objet** : les panneaux utilisateur et groupe affichent la date de création (`createdDateTime`), un badge **Synchronisé AD** / **Cloud** (`onPremisesSyncEnabled`), et le **créateur** en best-effort via les journaux d'audit Entra (objets récents). Endpoint `/api/directory/creator`, composant `ObjectInfo`.

---

## [1.16.0] — 2026-06-19

### Nouvelles fonctionnalités v1.16.0

- **Workflow d'offboarding** : bouton « Offboarder » dans la fiche utilisateur → désactive le compte, retire toutes les licences et toutes les appartenances aux groupes (Graph + pont pour les DL), avec une case optionnelle **« Convertir en boîte partagée »**. Rapport tolérant aux erreurs. Endpoint `/api/users/[id]/offboard`, audit `USER_OFFBOARD`.
- **Rollback UI** : bouton « Annuler » sur les lignes d'audit réversibles (licences, membres/propriétaires, DL, délégations, activation/désactivation). Exécute l'action inverse et la journalise. `/api/audit/[id]/rollback`.
- **Alerte groupes vides** : section tableau de bord listant les groupes M365/Sécurité sans aucun membre. `/api/anomalies/empty-groups` (via `$batch`).
- **Imbrication DL-dans-DL** dans l'arborescence : les nœuds DL chargent leurs sous-groupes via le pont Exchange à l'expansion.

### Corrections / robustesse v1.16.0

- **Pagination** : `listUsers` / `listGroups` suivent `@odata.nextLink` (helper `graphFetchAll`) — fin de la troncature silencieuse au-delà de 999 objets.
- **Throttling** : `graphFetch` et `graphBatch` réessaient en respectant l'en-tête `Retry-After` (429 / 503).

---

## [1.15.1] — 2026-06-19

### Corrections v1.15.1

- **Groupes sans propriétaire — type affiché** : chaque pastille indique désormais le type du groupe (M365 / Sécurité…). Les groupes M365 sans propriétaire étaient bien détectés mais indistinguables des groupes de sécurité faute d'étiquette.

---

## [1.15.0] — 2026-06-19

### Nouvelles fonctionnalités v1.15.0

- **Alerte « comptes désactivés propriétaires d'un groupe »** : le tableau de bord signale les comptes désactivés encore propriétaires d'un groupe (un propriétaire désactivé ne peut plus le gérer). Les groupes possédés sont affichés en pastilles cliquables dans « Gérer » → ouvre le panneau Propriétaires du groupe. Endpoint `/api/anomalies/orphans` enrichi (`ownedObjects`).
- **Alerte « groupes sans propriétaire »** : section dédiée listant les groupes M365 / Sécurité sans propriétaire (clic → ajout d'un propriétaire). Endpoint `/api/anomalies/ownerless` (DL exclues : `managedBy` non exposé par Graph).
- **Arborescence v2** : graphe d'imbrication précalculé en une passe via Graph `$batch` (`/api/groups/structure`). Expansion instantanée, chevron affiché uniquement si le nœud a des enfants, compteur de groupes liés, badge ⚠️ sans propriétaire sur les nœuds, et case « Groupes racines uniquement » immédiate.

### Notes v1.15.0

- L'arborescence s'appuie sur `memberOf` Graph (imbrication Sécurité/M365/Teams). L'imbrication DL-dans-DL (Exchange) n'y figure pas.

---

## [1.14.0] — 2026-06-19

### Nouvelles fonctionnalités v1.14.0

- **Écran Arborescence des groupes** : nouvel onglet visualisant l'imbrication des groupes (groupe membre d'un groupe). Bascule « Contient » / « Membre de » (vue inversée pour l'analyse d'impact), expansion paresseuse au clic, badges de type + Teams, garde anti-cycle. Imbrication Sécurité/M365 via Graph, Distribution via le pont Exchange (`GET /dl/members`).
- **Alertes groupes orphelins** : le tableau de bord signale les comptes **désactivés** et les **boîtes partagées/salles** encore membres de groupes. Les groupes par défaut (« Tous les utilisateurs », « All Users »…) sont exclus du décompte. Endpoint `/api/anomalies/orphans` (récupération `memberOf` par lots).

---

## [1.13.1] — 2026-06-18

### Corrections v1.13.1

- **Pont Exchange — `-Threads 1`** : le sidecar Pode tourne désormais sur un seul runspace. Corrige l'erreur « The term 'Remove-DistributionGroupMember' is not recognized » au premier clic (EXO v3 importe les cmdlets proxy uniquement dans le runspace qui s'est connecté ; un pool de runspaces provoquait l'échec au 1er appel, succès au 2nd).
- **Caddyfile** : fallback `{$APP_DOMAIN:localhost}` — évite le crash en boucle de Caddy (« unrecognized global option: tls ») quand `APP_DOMAIN` n'est pas défini.
- **Diagnostic Graph** : `graphFetch` logue désormais l'erreur Graph complète (`innerError`, request-id) et, sur 403, les scopes effectifs du jeton (`scp`).
- **Licences — message 403** : message explicite quand l'opération est refusée par Entra sur un **compte protégé** (détenteur d'un rôle admin → seul un Administrateur général peut modifier ses licences). Ce n'est pas un défaut de droits du compte connecté.

---

## [1.13.0] — 2026-06-18

### Nouvelles fonctionnalités v1.13.0

- **Accès par nom de domaine en HTTPS** : ajout d'un reverse proxy **Caddy** (service `caddy`) comme point d'entrée unique sur `APP_DOMAIN`, avec TLS via la CA interne de Caddy (`tls internal`). Le conteneur `app` n'expose plus de port hôte (accès uniquement via Caddy). Requis car Azure AD n'autorise l'HTTP que pour `localhost`.
- **Configuration** : nouvelles variables `APP_DOMAIN` + `NEXTAUTH_URL` en `https://`, `Caddyfile` à la racine. Guide complet : [docs/Deploiement-domaine.md](docs/Deploiement-domaine.md) (DNS, URI de redirection Azure AD, installation de la CA interne sur les postes).

---

## [1.12.0] — 2026-06-18

### Nouvelles fonctionnalités v1.12.0

- **Boîtes aux lettres partagées** : nouvelle page « Boîtes partagées » (lien dans la sidebar) listant les boîtes partagées du tenant, avec création (`New-Mailbox -Shared`) via le pont Exchange.
- **Délégations** : panneau latéral par boîte pour gérer les trois types de délégation — **Accès complet** (`Add/Remove-MailboxPermission`), **Envoyer en tant que** (`Add/Remove-RecipientPermission`), **Envoyer de la part de** (`Set-Mailbox -GrantSendOnBehalfTo`). Ajout via sélecteur d'utilisateur, retrait par ligne, bouton de rafraîchissement.
- **Audit** : nouvelles actions `SHARED_MAILBOX_CREATE`, `MAILBOX_PERMISSION_ADD`, `MAILBOX_PERMISSION_REMOVE`.

Étape 4 (dernière) de l'ADR du pont Exchange — le périmètre Exchange du CADRAGE (listes de distribution + boîtes partagées) est désormais couvert.

---

## [1.11.0] — 2026-06-17

### Nouvelles fonctionnalités v1.11.0

- **Propriétaires de listes de distribution** : lecture et gestion (ajout/retrait) des propriétaires de DL via le pont Exchange (champ `ManagedBy`, `Set-DistributionGroup`). La notice « gérés dans Exchange Admin Center, non exposés par Graph » est remplacée par la liste réelle des propriétaires, modifiable depuis le panneau du groupe et le panneau utilisateur.
- **Création de vraies listes de distribution** : le type « Distribution » du dialog de création passe désormais par `New-DistributionGroup` (pont Exchange) au lieu de créer un groupe mail-enabled approximatif via Graph. Les types Sécurité et Microsoft 365 restent sur Graph.
- **Audit** : nouvelles actions `DL_OWNER_ADD`, `DL_OWNER_REMOVE`, `DL_CREATE`.

Étape 3 de l'ADR du pont Exchange ([docs/ADR-001-pont-exchange.md](docs/ADR-001-pont-exchange.md)). Reste l'étape 4 (boîtes partagées : création + délégation).

---

## [1.10.0] — 2026-06-16

### Nouvelles fonctionnalités v1.10.0

- **Pont Exchange Online** : nouveau service sidecar `exo-bridge` (PowerShell 7 + Pode, module `ExchangeOnlineManagement` v3, authentification application par certificat). Il expose une API REST interne consommée uniquement par l'app Next.js (réseau Docker interne, non publié) pour les opérations Exchange non couvertes par Microsoft Graph. Conception : [docs/ADR-001-pont-exchange.md](docs/ADR-001-pont-exchange.md).
- **Gestion des membres de listes de distribution** : l'ajout et le retrait de membres sur les listes de distribution et les groupes de sécurité à extension de messagerie passent désormais par le pont (`Add`/`Remove-DistributionGroupMember`). La bannière « à faire dans Exchange Admin Center » disparaît pour ces groupes. Disponible depuis le panneau du groupe et depuis le panneau utilisateur.
- **Garde de sécurité du canal app-only** : le pont agit avec un rôle Exchange Administrator applicatif. Avant chaque appel, `isExchangeAdmin()` re-vérifie que le compte connecté possède bien un rôle Exchange (ou Global Admin) — sinon `403`. Voir ADR-001 §4.
- **Audit** : nouvelles actions `DL_MEMBER_ADD` / `DL_MEMBER_REMOVE`.
- **Bouton de rafraîchissement** : icône dans le panneau du groupe pour recharger propriétaires et membres sans fermer/rouvrir le panneau (utile après le délai de propagation Exchange → Graph).

### Corrections v1.10.0

- **`getGroupBasic`** : les routes de mutation récupèrent le groupe avec un `$select` minimal. Les propriétés Exchange (`allowExternalSenders`, `requireSenderAuthenticationEnabled`) déclenchaient une erreur `[404] mailbox hosted on-premise` sur les listes de distribution, qui était mappée à tort en `exchange_managed`.
- **Fenêtre « Ajouter au groupe »** : correction du dimensionnement. Les éléments `grid` à largeur minimale `auto` laissaient les longues adresses e-mail déborder horizontalement (ascenseur hors cadre, pied de page désaligné). Ajout de `min-w-0` + `truncate` et largeur portée à `sm:max-w-md`.

---

## [1.9.0] — 2026-03-13

### Corrections v1.9.0

- **Groupes Exchange — bannière explicite** : tentative d'ajout/retrait sur un groupe géré par Exchange Online → bannière ambrée "Ce groupe est géré par Exchange Admin Center" au lieu d'un toast d'erreur générique. La bannière disparaît lors du changement de groupe. Gestion identique sur les routes `/members` et `/owners`.
- **Limitation documentée** : les listes de distribution Exchange ne peuvent pas être modifiées via Microsoft Graph API v1.0. La modification des membres nécessite Exchange Admin Center ou Exchange Online PowerShell (hors périmètre MVP).

---

## [1.8.0] — 2026-03-13

### Corrections v1.8.0

- **Absence — erreur trompeuse** : corrigé la chaîne d'erreur complète pour l'onglet Absence. `graphFetch` inclut désormais le code HTTP dans le message (`[403] ...`), la route détecte correctement les erreurs 403/401, et le frontend affiche le vrai message d'erreur Graph (en rouge, en monospace) au lieu d'afficher systématiquement le message "permission manquante" qui masquait le problème réel.

---

## [1.7.0] — 2026-03-13

### Nouvelles fonctionnalités v1.7.0

- **Panneau groupes glissant** : le bouton "Membres" et la navigation vers `/dashboard/groups/[id]` sont remplacés par un panneau latéral (Sheet) s'ouvrant au clic sur la ligne. Owners en haut, membres en dessous.
- **Propriétaires et membres dans les deux listes** : un utilisateur owner ET membre apparaît désormais dans chacune des deux sections.
- **Tri alphabétique** : owners et membres triés par `displayName` dans le panneau.
- **Notice listes de distribution** : pour les DL, un message explicite indique que les propriétaires ("Géré par") sont gérés dans Exchange Admin Center et ne sont pas exposés par Microsoft Graph (limitation API documentée — seuls les groupes M365, sécurité et sécurité mail-enabled supportent `/owners`).

### Corrections v1.7.0

- Propriétaires des groupes de sécurité désormais visibles : le select `userPrincipalName,jobTitle` causait un 400 silencieux sur les objets non-utilisateurs. Corrigé avec `id,displayName,mail`.

---

## [1.6.0] — 2026-03-12

### Nouvelles fonctionnalités v1.6.0

- **Noms de licences officiels** : dictionnaire remplacé par 609 entrées issues du fichier CSV de référence Microsoft (`Product names and service plan identifiers for licensing`). Couvre tous les plans M365, E3/E5, Dynamics 365, Power Platform, etc.
- **Propriétaires de groupes — tous types** : `listGroupOwners` utilise désormais `/owners` sans cast `/microsoft.graph.user`. Les propriétaires non-utilisateurs (contacts, service principals) sont inclus, ce qui corrige les groupes dont les owners n'apparaissaient pas.
- **Audit des paramètres d'administration** : chaque modification dans l'onglet Administration (toggle, rétention, mots-clés) est journalisée dans l'historique avec l'action `ADMIN_SETTINGS_UPDATE`, la valeur avant et après.
- **Accessibilité — contraste élevé** : remplacement du filtre CSS `invert/hue-rotate` (illisible) par des overrides de variables CSS. Fond blanc pur, texte noir pur, bordures noires. Règles `!important` ciblées sur `<main>` pour corriger les classes Tailwind en opacité réduite (`text-[#01031B]/40`, grays).
- **Mire de connexion** : numéro de version affiché à jour (`v1.6.0`).

### Corrections v1.6.0

- Badge « Paramètres admin » ajouté dans l'onglet Historique pour l'action `ADMIN_SETTINGS_UPDATE`.

---

## [1.5.0] — 2026-03-12

### Nouvelles fonctionnalités v1.5.0

- **Export CSV de l'historique** : bouton « Exporter CSV » dans l'onglet Historique. Colonnes : Date, Administrateur, Action, Détail.
- **Rétention paramétrable** : réglage dans Administration → Historique (30 / 60 / 90 / 180 / 365 jours ou illimité). Filtre côté API, ne supprime pas les données. Valeur par défaut : 90 jours.
- **Noms de produits EMS** : ajout de `EMS` → "Enterprise Mobility + Security E3", `EMSPREMIUM` → E5, `EMS_EDU` dans le dictionnaire des licences.
- **Accessibilité — contraste élevé** : remplacé par `filter: invert(1) hue-rotate(180deg) contrast(1.1)` — mode sombre haute lisibilité, fonctionne sur toutes les couleurs y compris hardcodées.
- **Message d'absence — erreur détaillée** : la bannière d'erreur MailboxSettings indique désormais les étapes à suivre (Azure AD → API permissions → MailboxSettings.ReadWrite + consentement admin + reconnexion).

### Corrections v1.5.0

- Suppression des colonnes membres/owners dans la liste des groupes (trop de requêtes).

---

## [1.4.0] — 2026-03-12

### Nouvelles fonctionnalités v1.4.0

- **Compteurs membres/owners dans la liste des groupes** : deux nouvelles colonnes affichent le nombre de membres et d'owners de chaque groupe. Les compteurs sont chargés en parallèle via l'API `$batch` de Microsoft Graph (10 groupes par lot, max 20 requêtes par appel).
- **Connexions — 50 dernières** : l'historique passe de 20 à 50 entrées.
- **Connexions — export CSV** : bouton « Exporter CSV » dans l'onglet Connexions de la fiche utilisateur. Colonnes : Date, Application, Résultat, IP, Lieu, Client.
- **Noms de produits** : les cartes SKU du tableau de bord et de l'onglet Licences n'affichent plus l'identifiant technique `skuPartNumber` en sous-titre.
- **Accessibilité — contraste élevé** : remplace le filtre CSS agressif (`contrast(2.5)`) par des variables CSS ciblées + `contrast(1.4)` pour un résultat lisible.
- **Version** : numéro de version dans la sidebar et l'administration mis à jour (`v1.4.0`).

### Technique v1.4.0

- Nouveau service `listGroupCounts(token, groupIds[])` dans `services/graph/groups.ts` — utilise `/$batch`.
- Nouvelle route API `POST /api/groups/counts` — corps `{ ids: string[] }`, retourne `Record<string, { memberCount, ownerCount }>`.

---

## [1.3.0] — 2026-03-12

### Correctif sécurité

- **Blocage SSO sans rôle admin** : le callback `signIn` est réintégré sans modification des scopes OAuth (la coupure en v1.2.0 était causée par l'ajout de scopes non consentis). Seuls les comptes avec un rôle Azure AD valide peuvent se connecter. Redirection vers `/auth/error?error=AccessDenied` sinon.

### Fonctionnalités ajoutées

- **Actifs** (Santé des comptes) : affiche la répartition par type primaire (utilisateurs, boîtes partagées, salles, comptes service…) sous le compteur.
- **Invités** (Santé des comptes) : affiche le nombre d'invités avec et sans licence (indicateur de risque).
- **Exporter JSON** (Administration) : télécharge tous les paramètres locaux sous forme de fichier JSON horodaté.
- **Importer JSON** (Administration) : charge un fichier exporté précédemment et applique les paramètres immédiatement. Note : la configuration SSO (variables d'environnement Azure AD) n'est pas incluse.

### Hors périmètre

- **Création/suppression d'utilisateur en console** : opérations déléguées au portail Entra officiel.
- **Renvoi de mail** : `forwardingSmtpAddress` n'est disponible que sur l'endpoint beta de Microsoft Graph, pas sur v1.0.

---

## [1.2.0] — 2026-03-12

### Sécurité

- **Contrôle d'accès au login** : le callback `signIn` vérifie les rôles Azure AD avant d'autoriser l'accès. Si aucun rôle admin valide n'est présent, redirection vers `/auth/error?error=AccessDenied`. Rôles acceptés : Global Admin, User Admin, Helpdesk Admin, License Admin, Groups Admin, Directory Readers, Exchange Admin, Security Admin, Auth Admin, App Admin, Teams Admin.
- Page d'erreur d'authentification redessinée avec icônes et messages lisibles.

### Nouvelles fonctionnalités

#### Fiche utilisateur — nouvelles actions

- **Désactiver / réactiver un compte** : bouton avec confirmation inline (masquable via l'Administration). Journalisé en `ACCOUNT_DISABLE` / `ACCOUNT_ENABLE`.
- **Attribution de rôles AD** : onglet « Rôles AD » (masquable). Attribuer / retirer des rôles Azure AD avec confirmation inline. Journalisé en `ROLE_ASSIGN` / `ROLE_REMOVE`.
- **Message d'absence mail (OOO)** : onglet « Absence ». Configure `automaticRepliesSetting` via `mailboxSettings`. Journalisé en `OOO_UPDATE`.
- **Statut Teams** : section dans l'onglet Absence. Gestion gracieuse des 403 si `Presence.ReadWrite.All` n'est pas consenti. Journalisé en `TEAMS_STATUS_UPDATE`.

#### Tri des colonnes

- Toutes les vues tabulaires (Utilisateurs, Groupes, Détail groupe, Audit) supportent le tri ascendant/descendant au clic sur les en-têtes de colonnes.

#### Tableau de bord — précisions

- Les comptes désactivés affichent leur répartition par type primaire (boîtes partagées, salles, équipements…).
- Chaque type de compte affiche un tooltip expliquant la règle de classification.

### Améliorations

- Nouveaux labels dans l'historique : `ACCOUNT_DISABLE`, `ACCOUNT_ENABLE`, `ROLE_ASSIGN`, `ROLE_REMOVE`, `OOO_UPDATE`, `TEAMS_STATUS_UPDATE`.
- Onglet « Rôles AD » et bouton désactiver masquables depuis l'Administration.
- Composant `PermissionWarning` pour avertir en cas de 403 Graph (permissions manquantes).
- Permissions OAuth étendues : `MailboxSettings.ReadWrite`, `Presence.ReadWrite.All`.

### Architecture

- Nouveau service `src/services/graph/roles.ts`.
- Nouvelles routes API : `users/[id]` PATCH, `users/[id]/mailbox-settings`, `users/[id]/teams-presence`, `users/[id]/roles`, `roles`.
- Hook `src/lib/use-sort.ts` + composant `src/components/ui/sortable-head.tsx` pour le tri générique.

---

## [1.1.0] — 2026-03-12

### Nouveautés

#### Interface responsive (mobile/tablette)
- Sidebar masquée sur mobile avec un bouton hamburger dans la barre de navigation supérieure
- Overlay sombre sur mobile lorsque la sidebar est ouverte
- Padding adaptatif du contenu principal selon la taille d'écran (`p-4` → `p-8`)
- Composant `DashboardShell` pour encapsuler la logique de mise en page responsive

#### Accessibilité visuelle
- Bouton **Accessibilité** dans la sidebar avec 6 modes visuels :
  - Normal (défaut)
  - Monochrome (niveaux de gris)
  - Contraste élevé
  - Protanopie (daltonisme rouge)
  - Deutéranopie (daltonisme vert)
  - Tritanopie (daltonisme bleu-jaune)
- Filtres SVG `feColorMatrix` pour la simulation de daltonisme
- Mode persisté dans `localStorage`
- Indication visuelle « actif » dans la sidebar quand un mode est activé

#### Tableau de bord — statistiques cliquables
- Chaque ligne de **Types de comptes** navigue vers `/dashboard/users?type=xxx`
- Chaque ligne de **Types de groupes** navigue vers `/dashboard/groups?type=xxx`
- Les blocs **Actifs** / **Désactivés** / **Invités** de Santé des comptes naviguent vers la liste filtrée correspondante

#### Tableau de bord — anomalies
- Cliquer sur un compte dans le dialogue « Gérer » ouvre directement son panneau de gestion des licences
- Le dialogue se ferme automatiquement lors de ce clic

#### Onglet Utilisateurs
- Sélection des colonnes **persistée** dans `localStorage` (survit aux changements d'onglet)
- Filtres **type** et **statut** initialisables depuis l'URL (`?type=xxx&status=xxx`)
- **Scrollbar horizontale** sur le tableau pour afficher toutes les colonnes
- Bouton « Supprimer le compte » dans la fiche utilisateur (masqué par défaut, ouverture du portail Entra)

#### Onglet Groupes
- Filtre **type** initialisable depuis l'URL (`?type=xxx`)

#### Onglet Licences — refonte complète
- **Cartes SKU** en grille (au lieu d'un tableau par utilisateur)
- Panneau latéral **Bénéficiaires** avec liste des utilisateurs ayant la licence et bouton « Retirer »
- Section **Assigner** pour attribuer la licence à un utilisateur
- Navigation depuis le tableau de bord (clic sur une carte SKU) toujours fonctionnelle

#### Fiche utilisateur
- Prop `initialTab` sur `UserGroupsSheet` pour ouvrir directement l'onglet **Licences** ou **Groupes**
- Bouton « Supprimer le compte » (conditionnel sur le paramètre admin `showDeleteUser`)

#### Administration
- Nouveau paramètre **Afficher la suppression de compte** (`showDeleteUser`, masqué par défaut)
- Version affichée : v1.1.0

### Corrections

- Suppression de `sticky top-0` sur la sidebar (désormais gérée par `DashboardShell`)
- `InactivityWatcher` intégré dans `DashboardShell` (simplification du layout)

---

## [1.0.0] — 2026-02-28

### Fonctionnalités initiales

- Authentification SSO Microsoft via NextAuth v4 + Azure AD (JWT pur, sans PrismaAdapter)
- **Tableau de bord** : KPIs, anomalies, répartition types de comptes/groupes, SKUs cliquables, audit récent, export CSV
- **Utilisateurs** : liste filtrée avec détection des types de comptes, fiche avec gestion des groupes et licences, réinitialisation de mot de passe
- **Groupes** : liste, détail membres/owners, création, ajout/retrait de membres et owners
- **Licences** : vue par utilisateur, assignation et retrait de licences
- **Historique** : audit log des modifications (groupe, licence, MDP)
- **Administration** : paramètres locaux (localStorage) pour masquer les actions sensibles, mots-clés personnalisés pour la détection des types de comptes
- Journalisation audit via `logAudit()` / table `audit_logs` (Prisma + PostgreSQL)
- Design Conserto : Dark Blue `#01031B`, Pink `#D8346E`, shadcn/ui v4
