# M365 Administrator

Outil d'administration centralisé pour Microsoft 365, conçu pour remplacer les consoles Entra, Exchange et Admin Center par une interface unique, rapide et fiable.

## Fonctionnalités

### Tableau de bord

- KPIs tenant (utilisateurs, groupes, licences, **MFA activé**, **administrateurs**), répartition par type de compte, actifs / désactivés. Les cartes MFA et Administrateurs ouvrent le rapport détaillé correspondant
- Abonnements Microsoft 365 avec jauge de consommation, audit récent
- **Sécurité du tenant** (4 tuiles avec statut OK / À vérifier) : accès conditionnel (stratégies actives, MFA imposé aux administrateurs généraux et à tous les utilisateurs, paramètres de sécurité par défaut), **confiance MFA envers les invités** (accès inter-locataires, par défaut et par partenaire), **redirections mail vers l'extérieur** (transferts au niveau boîte), **synchronisation AD** (alerte au-delà de 3 h)
- **Usage** : adoption Microsoft 365 Copilot sur 28 jours (licences inutilisées) et boîtes aux lettres / OneDrive remplis à 90 % ou plus
- **Détection d'anomalies**, les plus graves en premier : **administrateurs sans MFA**, **comptes désactivés détenant un rôle**, **trop d'administrateurs généraux** (5 ou plus), **boîtes partagées / salles dont la connexion est autorisée**, comptes désactivés licenciés, invités licenciés, boîtes partagées/ressources licenciées, désactivés/ressources encore membres de groupes, **groupes à propriétaire désactivé**, groupes sans propriétaire, groupes vides, licences en conflit
- **Utilisateurs & invités inactifs** (nécessite Entra Premium), pages dédiées
- Export CSV des anomalies, export PDF du tableau de bord

### Utilisateurs

- Liste de tous les types de comptes, détection automatique du type, filtres (type, statut, département), tri, colonnes persistées, pagination
- Panneau latéral : groupes, **boîtes partagées** (délégations directes : accès complet, envoyer en tant que, de la part de), licences, **connexions** (journal + export CSV), **rôles Azure AD**, **absence** (réponse automatique + statut Teams), **statut MFA / méthodes d'authentification**
- **Copie des accès vers un autre utilisateur** (« Copier vers… ») : depuis l'onglet Groupes (appartenances directes, rôle membre) ou l'onglet Boîtes partagées (délégations). Aperçu avec cases à cocher, accès **déjà attribués signalés dans un rapport final** (Ajouté / Déjà membre / Ignoré / Erreur), export Excel, annulation en un clic ; chaque ajout est journalisé et annulable depuis l'historique. Groupes dynamiques et synchronisés depuis l'AD ignorés avec motif
- Réinitialisation de mot de passe, activation / désactivation, **offboarding**, actions groupées

### Groupes & arborescence

- Liste par type (Microsoft 365, distribution, sécurité), création, gestion membres/owners
- **Arborescence** des groupes (imbrication) avec expansion à la demande

### Boîtes partagées

- Liste, création et gestion des délégations (via le pont Exchange)
- **Connexion du compte** de chaque boîte (autorisée / bloquée), avec filtres et export. Bouton **Bloquer** (ou **Autoriser**) par boîte ou **Tout bloquer**, avec confirmation. Le compte est désactivé mais la boîte et ses délégations restent utilisables. Chaque changement est audité (`ACCOUNT_DISABLE` / `ACCOUNT_ENABLE`) et annulable
- **Délégations orphelines** : détection des permissions détenues par un compte supprimé (SID non résolu) — badge « Compte supprimé » dans le panneau (nom retrouvé via la corbeille Azure) + **rapport global** avec nettoyage en un clic

### Redirections mail

- **Vue d'ensemble du tenant** (affichée tant qu'aucun compte n'est analysé) : tous les transferts au niveau boîte, avec badge **Externe** quand la destination n'est pas un domaine accepté, filtre « vers l'extérieur uniquement », recherche, export Excel et bouton *Analyser* par boîte. Lien direct filtré : `/dashboard/mail-forwarding?view=external` (utilisé par le tableau de bord)
- Pour un compte donné (via le pont Exchange, lecture seule) : redirections **depuis** ce compte (transfert de boîte `ForwardingAddress` / `ForwardingSmtpAddress`, règles de boîte de réception qui transfèrent ou redirigent) et **vers** ce compte (boîtes qui lui transfèrent leurs messages)
- Option **analyse complète** : règles de boîte de toutes les autres boîtes qui ciblent ce compte (lent, parcourt tout le tenant)
- **Règles de flux Exchange** qui redirigent ou copient vers ce compte, ou portent sur ses messages
- Export Excel, lien direct `/dashboard/mail-forwarding?account=<adresse>` — rôle Exchange Administrator requis

### Accès conditionnel & connexions à risque

- **Stratégies d'accès conditionnel** : liste triable (nom, état, utilisateurs/groupes et applications ciblés — noms résolus, contrôles d'octroi, dernière modification), avec détail dépliable par stratégie (plateformes, types de client, emplacements, niveaux de risque, contrôles de session)
- **Connexions à risque** (Identity Protection) : détections de risque (niveau, type, motif détaillé, IP, localisation, date), nécessite une licence **Microsoft Entra ID P2** ; la bannière d'indisponibilité indique si une licence incluant P2 est déjà présente sur le tenant

### Journaux de connexion

- Analyse des connexions Entra ID du tenant sur 24h ou 7 jours : tuiles de synthèse (total, % succès, % MFA, % authentification legacy), timeline succès/échec, top applications/pays/IP/motifs d'échec, tableau détaillé des 100 événements les plus récents (export Excel)
- Aucune permission supplémentaire (`AuditLog.Read.All`, déjà optionnelle) ; analyse plafonnée à 2000 événements par souci de performance (Graph ne permet pas d'agréger côté serveur), signalé explicitement si atteint

### Sites SharePoint

- Écran dédié : tableau triable des sites (volumes, fichiers, activité, pages vues), recherche
- **Info-bulle de paramétrage par site** (via PnP app-only) : partage externe, verrou, étiquette de confidentialité, quota configuré, modèle, hub, connexion à un Groupe M365, accès conditionnel, scripts personnalisés

### Partages externes

- Inventaire des fichiers et dossiers SharePoint / OneDrive partagés : type de partage (lien « Tout le monde », organisation, personnes, accès direct), destinataire (invité Entra, externe SharePoint, domaine externe), droit, expiration, mot de passe
- **Partages orphelins** : destinataire supprimé ou désactivé, OneDrive dont le propriétaire est parti. Également : liens anonymes, liens externes sans expiration, modification externe
- Vues Partages / Avec qui / Par site, filtres, recherche, export Excel (3 feuilles)
- Analyse en arrière-plan, avec ou sans les OneDrive. Elle peut durer plusieurs dizaines de minutes sur un grand tenant. Elle requiert `Sites.Read.All` (Application) et le rôle Administrateur SharePoint ou général. Lecture seule

### Comptes supprimés

- Écran dédié listant la **corbeille Azure AD** (comptes supprimés < 30 j avant purge) : nom, UPN, **SID**, date de suppression, jours restants — utile pour corréler avec les délégations orphelines

### Postes de travail

- Vue **unifiée** des machines corrélées à travers **Entra ID**, **Intune** et **Autopilot** (dédoublonnage par identifiant d'appareil Azure AD puis numéro de série) : Machine, OS, Propriétaire, Présence par source, dernière activité, conformité — recherche, tri par colonne, export Excel
- **« Supprimer partout »** (1 clic + confirmation) retire la machine de **tous les référentiels** où elle existe, sans changer de console — opération **irréversible** et **journalisée** (`DEVICE_DELETE`), avec résultat par source. Ne touche pas l'AD on-premise (postes hybrides — hors portée Graph)
- **Badge « Propriétaire désactivé »** (croisement avec `accountEnabled`) et **surbrillance des noms en doublon** pour repérer machines orphelines et homonymes

### Élévations (Intune EPM)

- Demandes d'élévation **« validées par le support »** d'Intune Endpoint Privilege Management (30 derniers jours) : utilisateur, poste, fichier, éditeur, motif, statut ; filtres, recherche, export Excel
- **Approuver / Refuser / Révoquer** avec justification obligatoire (enregistrée dans Intune), audit `EPM_ELEVATION_*` ; une approbation est annulable (révocation) depuis le toast ou l'Historique
- **Notification dans l'application** : vérification toutes les minutes, toast à l'arrivée d'une nouvelle demande et pastille du nombre de demandes en attente dans le menu
- Requiert une licence Intune EPM, `epm` dans `GRAPH_FEATURES`, le rôle Administrateur Intune (ou général) et la permission Intune « Endpoint Privilege Management Elevation Requests »

### Rôles

- Attributions de rôles Entra en distinguant **rôles directs** (attribués à un compte ou à une application) et **groupes de rôle** (groupes attribuables à un rôle, avec leurs membres) ; attributions éligibles PIM en lecture quand la licence le permet
- **Ajout / retrait** d'une attribution et des membres d'un groupe de rôle, avec confirmation, audit (`ROLE_ASSIGNMENT_ADD/REMOVE`, `GROUP_MEMBER_ADD/REMOVE`) et annulation ; le retrait du dernier Administrateur général est refusé
- Modifications réservées aux rôles Administrateur général et Administrateur de rôle privilégié ; requiert `roles` dans `GRAPH_FEATURES`

### Conformité

- **Conformité des postes** (Intune) : conformes / non conformes / en période de grâce, répartition par système, stratégies de conformité et paramètres en échec
- **Posture de sécurité** : Microsoft Secure Score, évolution et recommandations (à faire / fait / risque accepté)
- **Purview** : étiquettes de confidentialité et étiquettes de rétention
- Lecture seule ; requiert `compliance` dans `GRAPH_FEATURES`. Chaque section se désactive proprement si sa permission ou sa licence manque

### Licences

- Assignation / retrait par SKU, noms conviviaux, vue par utilisateur, ancienneté du compte

### Copilot

- **Microsoft 365 Copilot** (rapport Graph, automatique) : licences attribuées / achetées par SKU, utilisateurs actifs et taux d'adoption, **licences à réaffecter** (aucune activité sur la période), prompts, utilisateurs actifs par application, détail par utilisateur — période 7 / 28 / 90 / 180 jours, export Excel
- **Copilot Cowork** : Microsoft ne publie pas d'API pour Cowork ni pour les Copilot Credits → **import du CSV** exporté depuis le centre d'administration (Copilot → Cowork → Utilisation → Exporter). Colonnes reconnues en anglais ou en français ; imports conservés et partagés entre administrateurs (historique, suppression) ; synthèse, top utilisateurs, répartition tâches lancées / planifiées, export Excel

### Stockage

- Espace **OneDrive** et **Exchange** (utilisé / quota — quota Exchange réel via le pont) et **SharePoint** (part du total consommé, type de site, noms résolus via `getAllSites`)

### Sécurité & administration

- **Applications** : inventaire de sécurité en trois onglets.
  - **Inscriptions** : créateur (conservé en base au-delà des 30 j du journal Entra), propriétaires avec ajout (annulable), activité (dormantes / jamais utilisées), identifiants fédérés, adresses de redirection risquées, permissions sensibles.
  - **Permissions applicatives** et **Consentements délégués** : niveau de risque de chaque permission (critique / élevé / standard), origine de l'application (interne, Microsoft, tierce, identité managée) et éditeur vérifié ou non.
  - Lecture : `Application.Read.All`, `Directory.Read.All`.
- **Secrets & certificats** d'applications : durée de validité (filtre « Durée excessive » : secret > 12 mois, certificat > 24 mois), suppression d'un secret (irréversible, confirmation par saisie de `SUPPRIMER`, audit) ; expiration et **dernière utilisation** de chaque secret / certificat et de son application (connexions applicatives et déléguées), origine de chaque application (date de création, créateur d'après le journal d'audit si récent, sinon propriétaires), filtres **« À renouveler en priorité »** (expire sous 30 j et encore utilisé), **« Inutilisés »** (90 j+ ou jamais, candidats à la suppression) et **« Sans propriétaire »**. Source : rapports d'activité Entra (préversion), `AuditLog.Read.All` + rôle de lecture
- **Administration** : paramètres d'interface (masquer des actions sensibles), mots-clés de détection de type, configuration SSO, **comptes administrateur locaux (accès de secours) avec 2FA TOTP**, santé du pont Exchange, export/import des paramètres
- **Historique** d'audit complet (Qui/Quand/Quoi/Cible), rétention configurable, rollback, export CSV

### Rapports

- Écran dédié : **générateur d'exports Excel configurables**. On choisit un rapport, on sélectionne la portée, et on obtient un classeur avec une **feuille consolidée + une feuille par entité**
- **« Afficher »** : consultation du rapport directement dans la fenêtre (un onglet par feuille, filtre, tri par colonne), puis téléchargement Excel si besoin ; **« Exporter »** télécharge directement
- Rapports disponibles : **membres de listes de distribution** (multi-DL), **membres de groupes** (multi-groupes), **groupes par utilisateur** (multi-utilisateurs), **propriétaires de groupes/DL** (met en évidence ceux sans propriétaire), **utilisateurs & licences**, **état MFA des comptes**, **comptes administrateurs**
- **État MFA** : MFA actif / inactif par compte, méthodes enregistrées, méthode par défaut, capacité sans mot de passe, origine (Interne / Invité), colonne Administrateur ; **comparatif internes / invités** et feuilles dédiées aux internes et aux invités sans MFA. Pour un invité, seules les méthodes enregistrées dans ce tenant sont visibles : un invité qui fait son MFA dans son tenant d'origine apparaît « Inactif ». Source : rapport Entra *User registration details* (licence Entra ID P1), avec repli automatique sur la lecture des méthodes compte par compte
- **Comptes administrateurs** : tous les détenteurs d'un rôle Entra (attributions actives, y compris via un groupe attribuable à un rôle ; attributions éligibles PIM si licence Entra ID P2), rôles critiques signalés, statut du compte et état MFA ; feuilles Synthèse, Par compte, Attributions
- Colonne **« Statut du compte »** (Actif / Désactivé) dans tous les rapports listant des utilisateurs (membres, utilisateurs sélectionnés, propriétaires) ; le message de fin signale les comptes désactivés et les groupes dont tous les propriétaires sont désactivés
- Lecture seule (aucune modification), **aucune permission supplémentaire**. Pour l'état MFA, le compte connecté doit avoir un rôle de lecture des rapports (ex. Lecteur général)

### Exports Excel

- **Exports `.xlsx`** sur tous les écrans en liste (Utilisateurs, Groupes, Licences, Boîtes partagées, Stockage, Sites SharePoint, Partages externes, Accès conditionnel, Journaux de connexion, Comptes supprimés, Délégations orphelines, Secrets & certificats, inactifs, Postes de travail, Copilot, Historique) — colonnes détaillées, respectent les filtres en cours
- **Tableau de bord** : export global multi-onglets (« Tout exporter ») + un export par cadre

### Confort & accessibilité

- Mode clair / sombre + couleurs d'accent, 6 modes d'accessibilité, interface responsive, déconnexion automatique après inactivité

**Hors périmètre :** création et suppression de comptes utilisateurs.

## Prérequis

- Docker et Docker Compose
- Un tenant Microsoft 365
- Un compte avec droits d'administration sur le tenant
- Une App Registration Azure AD (voir [Configuration Azure AD](#configuration-azure-ad))

## Démarrage rapide

```bash
# 1. Copier et remplir les variables d'environnement
cp .env.example .env

# 2. Lancer la stack (build + migrate + démarrage)
docker compose up -d --build
```

Accéder à l'application : `https://<APP_DOMAIN>` (servi par Caddy en HTTPS).
Mise en place du domaine et du certificat : voir [docs/Deploiement-domaine.md](docs/Deploiement-domaine.md).
Mise en production sur un hyperviseur Proxmox VE (VM, secrets, sauvegardes, supervision, mises à jour) : voir [docs/Deploiement-Proxmox.md](docs/Deploiement-Proxmox.md).

## Configuration Azure AD

Dans le portail Azure → App registrations → New registration :

1. **Redirect URI** : `https://<APP_DOMAIN>/api/auth/callback/azure-ad` (HTTPS obligatoire hors `localhost`)
2. **Permissions API** (Microsoft Graph, type **Délégué**).

   Requises (demandées automatiquement à la connexion) :
   - `User.ReadWrite.All` — utilisateurs, réinitialisation MDP, activation/désactivation, licences
   - `Group.ReadWrite.All` — groupes (création, membres, owners)
   - `GroupMember.ReadWrite.All` — membres de groupe
   - `Directory.ReadWrite.All` — rôles d'annuaire et opérations annuaire
   - `Organization.Read.All` — abonnements / SKUs de licences
   - `MailboxSettings.ReadWrite` — réponses automatiques (absence)
   - `UserAuthenticationMethod.Read.All` — statut MFA / méthodes d'authentification par utilisateur ; avec `AuditLog.Read.All`, rapport **État MFA** et carte MFA du tableau de bord

   Optionnelles (déjà déclarées dans le scope demandé au login ; il reste à accorder le consentement admin Azure pour activer la fonctionnalité — sans elles, la fonctionnalité se désactive proprement) :
   - `AuditLog.Read.All` — journal de connexion détaillé (onglet Connexions) + « créé par » (auteur d'un objet)
   - `Application.Read.All` — alertes d'expiration des secrets/certificats d'applications ; avec `AuditLog.Read.All`, dernière utilisation des secrets/certificats et des applications
   - `Reports.Read.All` — pages **Stockage** (espace OneDrive / Exchange / SharePoint) et **Copilot** (utilisation Microsoft 365 Copilot ; rôle de lecture des rapports requis pour le compte connecté). Rapports avec ~1-2 j de latence. Pour afficher les noms réels plutôt que des identifiants masqués, désactiver l'anonymisation : centre d'admin Microsoft 365 → Paramètres → Rapports → décocher « Afficher les noms masqués ».
   - `Sites.Read.All` (**type Application**, pas Délégué) — page Stockage / SharePoint : résout les vrais noms et URLs des sites via `/sites/getAllSites` (réservé à l'app-only). Utilise le flux client-credentials de l'app registration (CLIENT_ID/SECRET). Best-effort : sans cette permission applicative consentie, le nom dérivé (URL ou groupe de propriétaires) est affiché à la place.
   - `Policy.Read.All` — page Accès conditionnel : liste des stratégies. Sans elle, l'écran fonctionne mais affiche une bannière « indisponible » sur cette section.
   - `IdentityRiskEvent.Read.All` — page Accès conditionnel : connexions à risque (Identity Protection). Nécessite en plus une licence **Microsoft Entra ID P2** sur le tenant ; sans l'une ou l'autre, la section se désactive proprement.
   - `Device.ReadWrite.All` — page Postes de travail : lecture et suppression des appareils **Entra ID**. Sans elle, la source Entra apparaît « ✗ » et est ignorée.
   - `DeviceManagementManagedDevices.ReadWrite.All` — page Postes de travail : lecture et suppression des appareils **Intune** (MDM). Source ignorée si absente.
   - `DeviceManagementServiceConfig.ReadWrite.All` — page Postes de travail : lecture et suppression des inscriptions **Autopilot**. Source ignorée si absente.

   Activables par fonctionnalité (variable `GRAPH_FEATURES`, liste séparée par des virgules). Elles ne sont demandées au login que si la fonctionnalité est activée, pour ne pas bloquer la connexion tant que le consentement n'est pas accordé. Ajouter les permissions en type **Délégué** (pas Application), accorder le consentement, renseigner `GRAPH_FEATURES`, recréer le conteneur puis se reconnecter :
   - `epm` — `DeviceManagementConfiguration.ReadWrite.All` : écran **Élévations** (Intune EPM)
   - `roles` — `RoleManagement.ReadWrite.Directory` : écran **Rôles** (ajout / retrait d'attributions)
   - `compliance` — `DeviceManagementConfiguration.Read.All`, `SecurityEvents.Read.All`, `SensitivityLabel.Read`, `InformationProtectionPolicy.Read`, `RecordsManagement.Read.All` : écran **Conformité**

   > **Note** : les permissions **déléguées** ne sont actives que si elles figurent **à la fois** dans le consentement Azure **et** dans la chaîne `scope` demandée au login (`src/lib/auth.ts`) — toutes celles listées ci-dessus (requises + optionnelles déléguées) y sont déjà déclarées ; il suffit d'accorder le consentement admin puis de se reconnecter (jeton régénéré au login). `Sites.Read.All` fait exception : c'est une permission **Application** (voir ci-dessous), obtenue en app-only côté serveur, sans rapport avec le scope de login.
   >
   > **Message de statut Teams** : Microsoft Graph ne fournit **pas** de permission déléguée permettant de définir la présence/le statut d'un *autre* utilisateur (`Presence.ReadWrite.All` n'existe pas ; `Presence.ReadWrite` ne couvre que le compte connecté). Cette fonctionnalité reste donc inopérante pour un tiers et n'est pas incluse dans les scopes demandés.

3. Accorder le consentement administrateur
4. Créer un **Client secret** et copier les valeurs dans `.env`

> **Pont Exchange (optionnel)** : les fonctionnalités listes de distribution et boîtes partagées passent par un service `exo-bridge` (PowerShell) en authentification **app-only** (certificat). Voir la documentation dédiée pour l'enregistrement d'application et la génération du certificat.
>
> **Paramètres de sites SharePoint (optionnel)** : l'info-bulle de paramétrage par site (page Sites SharePoint) utilise PnP PowerShell en app-only (même certificat) et nécessite la permission **`Sites.FullControl.All` de type Application sous la ressource « SharePoint »** (⚠️ pas « Microsoft Graph »), avec consentement admin. Sans elle, l'écran fonctionne mais sans la colonne Paramètres. URL admin optionnelle via `SPO_ADMIN_URL` (déduite de `EXO_ORG` sinon).

## Variables d'environnement

```env
AZURE_AD_CLIENT_ID=       # ID de l'application Azure AD
AZURE_AD_CLIENT_SECRET=   # Secret client Azure AD
AZURE_AD_TENANT_ID=       # ID du tenant Azure AD
APP_DOMAIN=               # Nom de domaine servi par Caddy (ex: onering.example.local)
NEXTAUTH_URL=             # URL HTTPS de l'app (https://<APP_DOMAIN>)
NEXTAUTH_SECRET=          # Clé secrète (openssl rand -base64 32)
POSTGRES_PASSWORD=        # Mot de passe PostgreSQL (choisir une valeur forte)
DATABASE_URL=             # URL PostgreSQL complète

# Pont Exchange (optionnel — listes de distribution & boîtes partagées)
EXO_BRIDGE_URL=           # URL interne du service exo-bridge (ex: http://exo-bridge:8080)
EXO_BRIDGE_SECRET=        # Secret partagé app <-> bridge (en-tête X-Bridge-Secret)
EXO_ORG=                  # Domaine tenant Exchange (ex: contoso.onmicrosoft.com)
EXO_APP_ID=               # App ID de l'enregistrement app-only Exchange
EXO_CERT_PASSWORD=        # Passphrase du certificat .pfx (choisir une valeur forte)

# Fonctionnalités à permissions optionnelles (ex: epm,roles,compliance)
GRAPH_FEATURES=
```

> Les secrets ci-dessus sont sensibles : ne jamais les committer (déjà couverts par `.gitignore`) et privilégier une passphrase/mot de passe fort pour `EXO_CERT_PASSWORD` et `POSTGRES_PASSWORD`.

## Développement local

```bash
npm install
docker compose up -d postgres   # BDD uniquement
npx prisma db push              # Appliquer le schéma (pas de migrations)
npm run dev                     # Serveur de développement sur :3000
```

## Architecture Docker

Services :

| Service      | Rôle                                                         |
|--------------|--------------------------------------------------------------|
| `caddy`      | Reverse-proxy HTTPS (TLS interne ou ACME), point d'entrée    |
| `app`        | Next.js 16 en mode standalone, port :3000                    |
| `exo-bridge` | Pont PowerShell/Pode pour Exchange Online (app-only, optionnel) |
| `migrate`    | Lance `prisma db push` puis s'arrête (exit 0)                |
| `postgres`   | PostgreSQL 16, volume persistant                             |

## Stack technique

Voir [docs/Architecture.md](docs/Architecture.md).

## Reprise de contexte

Voir [docs/Reprise.md](docs/Reprise.md).
