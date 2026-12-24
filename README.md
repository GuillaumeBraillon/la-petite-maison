# 🏡 La Petite Maison

Application web de gestion de la maison familiale « La Petite Maison » : réservations, membres, finances et vie de la famille autour de la maison.

Elle est responsive sur ordinateur et installable sur mobile (PWA), avec une page de présentation publique sur `/presentation`.

> 📌 Audit, priorités et suivi des évolutions : voir [`ROADMAP.md`](ROADMAP.md).
> 📜 Historique des versions : [`CHANGELOG.md`](CHANGELOG.md) (technique) et [`WHATS_NEW.md`](WHATS_NEW.md) (utilisateurs).

## 📋 Sommaire

- [Fonctionnalités](#-fonctionnalités)
- [Stack technique](#-stack-technique)
- [Architecture](#-architecture)
  - [Vue d'ensemble](#vue-densemble)
  - [Arborescence du front](#arborescence-du-front)
  - [Flux de données](#flux-de-données)
  - [Couche services](#couche-services)
  - [Rôles, autorisations et permissions](#rôles-autorisations-et-permissions)
  - [Notifications](#notifications)
  - [Emails : quand, par qui, pour qui](#emails--quand-par-qui-pour-qui)
  - [Finances](#finances)
- [Base de données](#-base-de-données)
- [Edge Functions](#-edge-functions)
- [Installation](#-installation)
- [Configuration](#️-configuration)
- [Scripts npm](#-scripts-npm)
- [Conventions de code](#-conventions-de-code)
- [Release, CI/CD et déploiement](#-release-cicd-et-déploiement)
- [Débogage](#-débogage)
- [Licence](#-licence)

---

## ✨ Fonctionnalités

| Module              | Ce qu'il permet                                                                                                                                                                                                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Tableau de bord** | KPI (locations, revenus, taux d'occupation), statuts par propriétaire, prochain séjour, demandes en attente, raccourcis vers les locations filtrées. Taux d'occupation : nuits des locations confirmées et terminées qui commencent dans l'année, divisées par le nombre de jours de l'année (100 % au plus) |
| **Calendrier**      | Vue mensuelle, séjours par défaut **du dimanche midi au dimanche midi suivant**, création rapide en cliquant sur un jour, vacances scolaires (zone A) et jours fériés                                                                                                                                        |
| **Locations**       | Statuts `pending` / `confirmed` / `rejected` / `completed`, tarif automatique (5 € par nuit et par personne) ou libre, frais d'électricité, dates réelles du séjour, paiement, notes, ajout à l'agenda (`.ics` / Google Agenda)                                                                              |
| **Membres**         | Rôles `admin` / `owner` / `sub_member`, rattachement d'un sub_member à son propriétaire, autorisation d'accès par un admin, création rapide d'un membre depuis le formulaire de location                                                                                                                     |
| **Finances**        | Revenus et dépenses par catégorie, revenus de location créés automatiquement au paiement, échéanciers de versements des propriétaires (mensuel, trimestriel, annuel), récapitulatif annuel, locations « à venir ». Réservé aux admins et owners                                                              |
| **Suggestions**     | Forum interne : messages par catégorie, réponses, votes                                                                                                                                                                                                                                                      |
| **Page publique**   | Présentation de la maison sur `/presentation` (texte Markdown et galerie photos), modifiable par les admins et owners                                                                                                                                                                                        |
| **Notifications**   | Centre de notifications dans l'app, notifications push (Web Push), emails transactionnels, préférences par utilisateur                                                                                                                                                                                       |
| **Nouveautés**      | Modale affichée une fois par version, alimentée par `WHATS_NEW.md`                                                                                                                                                                                                                                           |
| **Relances**        | Email automatique aux membres inactifs (cron quotidien)                                                                                                                                                                                                                                                      |
| **Compte**          | Connexion Google ou email/mot de passe. Pour les comptes email : changement d'email et réinitialisation du mot de passe                                                                                                                                                                                      |

---

## 🛠 Stack technique

| Couche           | Technologie                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------ |
| Front            | **React 18** + **TypeScript 5** (strict), sans routeur (vue pilotée par l'état)                              |
| Build            | **Vite 8**                                                                                                   |
| Styles           | **Tailwind CSS 3**, icônes **lucide-react**                                                                  |
| Backend          | **Supabase** : PostgreSQL + Row Level Security, Auth, Storage, Edge Functions (Deno)                         |
| Authentification | Supabase Auth : Google OAuth et email/mot de passe                                                           |
| Push             | Web Push + VAPID (`web-push` dans l'Edge Function), service worker `public/sw.js`                            |
| Email            | **Brevo**, appelé par l'API depuis l'Edge Function `send-email`                                              |
| Données externes | API ouverte `data.education.gouv.fr` (vacances scolaires), jours fériés calculés localement                  |
| Hébergement      | **Vercel** (SPA, Analytics, Speed Insights)                                                                  |
| CI/CD            | **GitHub Actions** (qualité, release, notification de déploiement, cron de relance)                          |
| Qualité          | ESLint 9 (flat config), Prettier 3, `tsc --noEmit`, Vitest 5 + Testing Library, tests SQL des règles d'accès |

---

## 🏗 Architecture

### Vue d'ensemble

```mermaid
flowchart LR
  subgraph Client["Navigateur / PWA"]
    UI["React SPA<br/>(Vercel)"]
    SW["Service worker<br/>public/sw.js"]
  end

  subgraph Supabase
    AUTH["Auth<br/>(Google, email)"]
    DB[("PostgreSQL<br/>+ RLS + triggers")]
    ST[("Storage<br/>public-page-images")]
    subgraph EF["Edge Functions (Deno)"]
      PUSH["send-push"]
      MAIL["send-email"]
      ICS["calendar-ics"]
      DEP["notify-deploy"]
      REM["inactive-login-reminder"]
      CSP["csp-report"]
      OUT["process-notification-outbox"]
    end
  end

  GH["GitHub Actions"]
  BREVO["Brevo<br/>(email)"]
  WP["Services Web Push<br/>(navigateurs)"]
  EDU["data.education.gouv.fr<br/>(vacances scolaires)"]

  UI -->|supabase-js| AUTH
  UI -->|PostgREST| DB
  UI --> ST
  UI -->|functions.invoke| PUSH
  UI -->|functions.invoke| MAIL
  UI -->|lien .ics| ICS
  UI --> EDU
  PUSH --> DB
  PUSH --> WP --> SW
  MAIL --> DB
  MAIL --> BREVO
  GH -->|push sur main| DEP --> PUSH
  GH -->|cron quotidien| REM --> BREVO
  GH -->|cron horaire, à blanc| OUT --> DB
```

Points clés :

- **Pas de serveur applicatif.** Le front parle directement à la base via `supabase-js` (PostgREST). **La sécurité repose sur les policies RLS** de PostgreSQL. Les droits affichés dans l'UI (`permissions.ts`) n'en sont que le reflet.
- **Les Edge Functions** prennent en charge tout ce qui a besoin d'un secret : clé service-role, clés VAPID, clé Brevo.
- **La logique financière** (création des revenus au paiement d'une location) est faite par **triggers SQL**. Les agrégats affichés sont calculés côté front.

### Arborescence du front

```
src/
├── main.tsx                 # Montage React + enregistrement du service worker
├── App.tsx                  # Session, chargement des données, navigation, deep links, route /presentation
├── types.ts                 # Types applicatifs (camelCase) : source de vérité
├── index.css
│
├── pages/                   # Une page par vue : Dashboard, Calendar, Rentals, Members,
│                            # Suggestions, Financials (lazy), PublicPage
├── components/
│   ├── app/                 # Coquille : layout + navigation, routeur de vues, bandeau d'impersonation
│   ├── Auth/                # Connexion, réinitialisation du mot de passe, accès refusé
│   ├── ui/                  # Composants réutilisables : Button, Modal, Combobox, toasts, carte utilisateur…
│   ├── calendar/  rentals/  members/  dashboard/
│   ├── finances/            # Mouvements, catégories, échéanciers, récapitulatif annuel
│   ├── suggestions/         # Forum : messages, réponses, votes
│   └── publicPage/          # Page publique : éditeur, Markdown, galerie, visionneuse
│
├── hooks/                   # useAuthorization, useFinancials, useRentalModals, usePushNotifications,
│                            # useUserNotifications, useCalendarEvents, useWhatsNew, usePWAInstall…
├── contexts/                # ErrorContext (erreurs bloquantes), ToastContext (retours d'action)
├── services/                # Accès aux données, règles métier, notifications (voir ci-dessous)
└── utils/                   # Dates, calendrier, jours fériés, locations, notifications
```

### Flux de données

```mermaid
flowchart TD
  A["AppShell + AppDataContext<br/>membre courant + membres + locations"] --> R["AppViewRouter<br/>(vue = état local, pas de routeur)"]
  R --> P1["DashboardPage"]
  R --> P2["CalendarPage"]
  R --> P3["RentalsPage"]
  R --> P4["MembersPage"]
  R --> P5["SuggestionsPage<br/>(charge ses propres données)"]
  R --> P6["FinancialsPage (lazy)<br/>useFinancials()"]
  P3 -->|"mutation via apiCrud<br/>puis mise à jour locale de la ligne"| A
```

- `AppShell` charge **une fois** le membre courant, la liste des membres et celle des locations, et les partage par `AppDataContext` (`useAppDataContext()` dans les pages et les hooks).
- Après une action sur une location, la ligne renvoyée par la base remplace l'ancienne dans la liste (`saveRentalLocally`, `removeRentalLocally`), sans tout recharger. Les actions sur les membres rechargent tout (`refresh()`).
- Les Finances (chargées à la demande) et les Suggestions ont leurs propres chargements.
- **Navigation** : la vue courante est un état (`AppView`). Des liens profonds sont gérés au démarrage (`?view=rentals&status=pending`, `?view=calendar`…), notamment depuis les emails.
- **Page publique** : si `location.pathname === "/presentation"`, `App.tsx` affiche `PublicPage` sans authentification. Vercel redirige toutes les routes vers `index.html` (`vercel.json`).
- **En-têtes de sécurité** : `vercel.json` envoie une CSP bloquante (violations journalisées par la fonction `csp-report`), et les en-têtes `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` et `Permissions-Policy`. Une nouvelle source externe doit être ajoutée à la CSP, sinon elle est bloquée en production.

### Couche services

| Fichier(s)                                           | Rôle                                                                                      |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `supabaseClient.ts`                                  | Client Supabase unique                                                                    |
| `api.ts`                                             | **Lectures** uniquement                                                                   |
| `apiCrud.ts`                                         | **Écritures** (create / update / delete). Déclenche les notifications sans les attendre   |
| `apiMappers.ts` + `dbTypes.ts`                       | **Seul endroit** de conversion entre la base (`snake_case`) et l'app (`camelCase`)        |
| `permissions.ts`                                     | Droits affichés dans l'UI selon le rôle (`getPermissions`, `getRentalActionPermissions`…) |
| `rentalStatus.ts`, `memberStatus.ts`                 | Libellés, couleurs et variantes des statuts                                               |
| `messageCatalog.ts`, `emailTemplates.ts`             | Textes des toasts, des push et des emails                                                 |
| `rentalNotifications.ts`, `emailNotifications.ts`    | Choix des destinataires et construction des messages pour chaque événement de location    |
| `rentalActorsService.ts`, `rentalMessageBuilder.ts`  | Résolution des acteurs d'une location (propriétaire, membre, validateurs)                 |
| `pushService.ts`, `emailService.ts`                  | Appels aux Edge Functions `send-push` et `send-email`                                     |
| `pushNotifications.ts`                               | Abonnement Web Push du navigateur (`PushManager`)                                         |
| `financialCalculations.ts`, `financialCategories.ts` | Montants en centimes, échéances attendues, résumés de période, récapitulatif annuel       |
| `calendarEvent.ts`                                   | Liens Google Agenda et `.ics`                                                             |
| `schoolHolidaysService.ts`                           | Vacances scolaires (zone A)                                                               |
| `appError.ts`, `logger.ts`                           | Construction des erreurs affichées, logs conditionnels                                    |
| `changelogParser.ts`, `whatsNewParser.ts`            | Lecture de `WHATS_NEW.md` pour la modale « Nouveautés »                                   |

### Rôles, autorisations et permissions

**Accès en deux étapes**

1. Première connexion : une ligne `members` est créée **en attente** (`is_allowed = false`), et les admins et validateurs sont notifiés.
2. Un admin complète le profil puis **autorise** l'accès. Le membre reçoit un email de bienvenue.

| Rôle                                  | Description                      | Droits principaux                                                                                                                                     |
| ------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `admin`                               | Administrateur                   | Tous les droits, dont l'autorisation des nouveaux comptes                                                                                             |
| `owner` + `isEditor` (« Validateur ») | Propriétaire éditeur             | Valide ou refuse les demandes, gère les locations, les membres (hors autorisation, rôle et statut « Validateur », réservés à l'admin) et les finances |
| `owner`                               | Propriétaire                     | Crée des demandes (`pending`), modifie ses propres locations (champs limités), consulte les finances                                                  |
| `sub_member`                          | Famille & amis d'un propriétaire | Crée des demandes et modifie celles qui le concernent (champs limités). Pas d'accès aux Membres ni aux Finances                                       |

- **Côté UI** : `src/services/permissions.ts`, plus `requiredRoles` dans la navigation (`src/components/app/navItems.tsx`).
- **Côté base** : les policies RLS de `supabase/schema.sql`, avec des fonctions de garde (`restricted_rental_*_is_safe`, `owner_editor_member_update_is_safe`…).
- **Toute modification de droits doit être faite des deux côtés.**
- Matrice détaillée champ par champ : [`.github/copilot-instructions.md`](.github/copilot-instructions.md).

### Notifications

```mermaid
sequenceDiagram
  participant U as Utilisateur (navigateur)
  participant C as apiCrud.ts
  participant N as rentalNotifications / emailNotifications
  participant P as Edge Function send-push
  participant M as Edge Function send-email
  participant DB as PostgreSQL
  participant SW as Service worker (destinataire)

  U->>C: createRental / updateRental / deleteRental
  C->>DB: écriture (RLS)
  C-->>N: void notifyX(...) (sans attendre)
  N->>DB: acteurs + audiences
  N->>P: payload + destinataires
  P->>DB: insère user_notifications, lit push_subscriptions
  P->>SW: Web Push (VAPID)
  SW-->>U: notification système + message "user-notifications-updated" aux onglets ouverts
  N->>M: sujet + HTML + destinataires
  M->>DB: filtre email_notifications_enabled
  M->>M: envoi via Brevo
```

- **Trois canaux** : le centre de notifications dans l'app (`user_notifications`), le push (`push_subscriptions`) et l'email (préférence `email_notifications_enabled`).
- Les envois sont **déclenchés par le navigateur** et ne bloquent jamais l'action. Ils sont désactivés en local selon `isLocalEnv()` et `VITE_DISABLE_PUSH_IN_DEV`.
- `send-push` purge automatiquement les abonnements expirés (HTTP 404/410).
- **Envoi par le serveur, en préparation** (`ROADMAP.md`, NOTIF-01) : chaque action sur une location est aussi enregistrée dans la table `notification_outbox` par un trigger. La fonction `process-notification-outbox` la traite toutes les heures en mode « à blanc » : elle calcule qui aurait été prévenu (`supabase/functions/_shared/rentalNotificationPlan.ts`) et avec quel message (`rentalNotificationContent.ts`), sans rien envoyer. Elle sait aussi envoyer ces messages (`notificationDispatch.ts`), si le secret `NOTIFICATION_OUTBOX_MODE` vaut `test` (tout vers un seul membre) ou `live` (envoi réel, à n'activer que lorsque l'application n'enverra plus rien elle-même). Les textes des notifications de location sont partagés entre l'application et le serveur (`supabase/functions/_shared/`).

### Emails : quand, par qui, pour qui

**Conditions pour recevoir un email de location**

Un membre ne reçoit les emails de locations que si les 3 conditions suivantes sont réunies :

1. il a une adresse email ;
2. son accès est autorisé (`is_allowed`) ;
3. il n'a **pas désactivé « Notifications par email »**. L'option est **activée par défaut** pour tout nouveau membre.
   - Pour la désactiver : menu utilisateur (clic sur son nom, en haut) → icône enveloppe.
   - Pour la réactiver : une icône enveloppe avec une croix apparaît dans la barre de navigation tant que les emails sont désactivés.

**Règles générales**

- **Ce qui ne déclenche pas d'email :** les actions faites depuis `localhost` ou en mode développement, et le paiement d'une location (push uniquement).
- **Dédoublonnage :** chaque personne ne reçoit qu'un seul email par événement, dans sa version la plus personnelle (propriétaire, membre, validateur ou observateur). Chaque email est adressé individuellement, sans les adresses des autres destinataires.
- **Autres canaux :** chaque événement de location crée aussi une notification dans l'app et un push. Ce tableau ne concerne que les emails.

**Vocabulaire**

| Terme                           | Définition                                                           |
| ------------------------------- | -------------------------------------------------------------------- |
| **Propriétaire de la location** | L'`owner` choisi dans la location                                    |
| **Membre de la location**       | Le membre « Famille & amis » (`sub_member`) rattaché, s'il y en a un |
| **Validateurs**                 | Les admins et les propriétaires éditeurs (`isEditor`)                |
| **Autres propriétaires**        | Les `owner` qui ne sont pas validateurs                              |

**Emails liés aux locations** (Brevo, via `send-email`, déclenchés par `src/services/emailNotifications.ts`)

| Événement                           | Qui peut le déclencher                                                    |         Propriétaire de la location          | Membre de la location |  Validateurs   | Autres propriétaires |
| ----------------------------------- | ------------------------------------------------------------------------- | :------------------------------------------: | :-------------------: | :------------: | :------------------: |
| Nouvelle demande / location         | Tout membre autorisé (admin, propriétaire, famille & amis)                |                      ✅                      |          ✅           | ✅ (à valider) |    ✅ (pour info)    |
| Location **confirmée**              | Validateurs (changement de statut)                                        |     ✅ avec liens « Ajouter à l'agenda »     | ✅ avec liens agenda  |       ✅       |          ✅          |
| Location **refusée**                | Validateurs                                                               |                      ✅                      |          ✅           |       ✅       |          ✅          |
| Location **remise en attente**      | Validateurs                                                               |                      ✅                      |          ✅           |       —        |          —           |
| Location **terminée**               | Validateurs (statut « Terminé » dans le formulaire)                       | ✅ récapitulatif : durée, électricité, total |   ✅ récapitulatif    |       ✅       |          ✅          |
| Location **supprimée**              | Admin et validateurs ; propriétaire et membre sur leurs propres locations |                      ✅                      |          ✅           |       ✅       |          ✅          |
| Location marquée payée ou non payée | Validateurs                                                               |             — (push uniquement)              |           —           |       —        |          —           |

**Emails liés aux comptes**

| Email                                | Déclencheur                                                                                                                                  | Destinataire                                                                                                                                                                                                                                        | Préférence email respectée ? | Envoyé par                                       |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------ |
| **Bienvenue**                        | Un **admin** autorise un membre (page Membres)                                                                                               | Le membre autorisé                                                                                                                                                                                                                                  | Non, toujours envoyé         | `send-email` (Brevo)                             |
| **Relance d'inactivité**             | Automatique, chaque jour à 08:00 UTC (GitHub Actions)                                                                                        | Membres autorisés avec un email, qui acceptent les emails, sans connexion depuis **30 jours** et pas relancés depuis **7 jours** ; **3 relances** au plus par absence. Les comptes email/mot de passe reçoivent en plus un lien de réinitialisation | Non                          | `inactive-login-reminder` → `send-email` (Brevo) |
| **Confirmation d'inscription**       | Création d'un compte email/mot de passe sur l'écran de connexion                                                                             | La personne qui s'inscrit                                                                                                                                                                                                                           | —                            | Supabase Auth                                    |
| **Réinitialisation du mot de passe** | « Mot de passe oublié » (connexion), carte utilisateur, ou un validateur depuis la fiche d'un membre (comptes email/mot de passe uniquement) | Le compte concerné                                                                                                                                                                                                                                  | —                            | Supabase Auth                                    |
| **Changement d'email**               | Carte utilisateur (comptes email/mot de passe uniquement)                                                                                    | La nouvelle adresse (et l'ancienne selon le réglage Supabase)                                                                                                                                                                                       | —                            | Supabase Auth                                    |

Les emails Supabase Auth utilisent les modèles et le serveur d'envoi configurés dans le dashboard Supabase (Authentication → Emails). Les seuils de la relance (30 et 7 jours) sont modifiables par les secrets `INACTIVE_REMINDER_*` ou lors d'un lancement manuel du workflow.

**Vérifier qu'un email est bien parti**

- **Logs de `send-email`** : dashboard Supabase → Edge Functions → `send-email` → Logs.
  - `completed` indique le nombre d'emails envoyés (`sent`) et en échec (`failed`) ;
  - `no_recipients` signifie qu'aucun destinataire n'avait activé les emails ;
  - `rejected` indique un appel refusé.
- **Historique Brevo** : dashboard Brevo → Transactionnel → Logs.
- **Qui reçoit les emails de location ?** Pour savoir combien de membres ont gardé les emails activés, lancez dans le dashboard Supabase (SQL Editor) :

  ```sql
  select role, is_editor, count(*) as autorises,
         count(*) filter (where email_notifications_enabled) as emails_actives
  from public.members
  where is_allowed
  group by role, is_editor
  order by role;
  ```

- **Tester sans déranger la famille** :
  - **Emails de location (`send-email`, Brevo)** : activez les emails sur votre compte, créez une demande de test dont vous êtes le propriétaire, vérifiez l'email reçu, puis supprimez la demande.
    - Si la requête ci-dessus montre que vous êtes seul à avoir activé les emails, personne d'autre ne reçoit d'email.
    - Les validateurs et propriétaires recevront quand même une **notification push et dans l'app**, pour la création comme pour la suppression.
    - Sinon, observez simplement la prochaine action réelle dans les logs.
  - **Emails Supabase Auth** : « Mot de passe oublié » sur l'écran de connexion, avec votre propre adresse.

Choix assumés (décisions dans `ROADMAP.md` et `AUDIT.md`) : l'auteur d'une action est aussi notifié, sur tous les canaux (D4), et tous les propriétaires et validateurs reçoivent le récapitulatif de clôture.

### Finances

| Table                          | Contenu                                                                                                                                                           |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `financial_categories`         | Catégories de revenus et de dépenses. Certaines catégories système sont protégées                                                                                 |
| `financial_transactions`       | Mouvements datés (`income` / `expense`) en `numeric(12,2)`. Source `manual` (saisie) ou `rental` (automatique). Jamais supprimés, seulement annulés (`voided_at`) |
| `owner_contribution_schedules` | Échéanciers de versements des propriétaires (montant, fréquence, jour, période active)                                                                            |

- **Paiement d'une location** : quand une location passe à `is_paid = true`, un trigger crée les transactions de revenu correspondantes, avec une part loyer et une part électricité. Il les annule quand le paiement est retiré.
- **Calculs côté front** (`financialCalculations.ts`) :
  - une location compte pour la date du séjour, pas du paiement ; à cheval sur deux années, elle est répartie au nombre de nuits (`rentalBudget.ts`) ;
  - ils sont faits **en centimes entiers** ;
  - ils produisent les échéances attendues, les résumés de période, le récapitulatif annuel et les locations « à venir ».

---

## 🗄 Base de données

| Table                                                                            | Rôle                                                                                         |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `members`                                                                        | Membres, rôle, autorisation, lien avec le compte Auth, préférences, dernière connexion       |
| `rentals`                                                                        | Locations : dates prévues et réelles, invités, tarifs, électricité, statut, paiement         |
| `push_subscriptions`                                                             | Abonnements Web Push par utilisateur Auth                                                    |
| `user_notifications`                                                             | Historique du centre de notifications                                                        |
| `notification_outbox`                                                            | File des événements de location à notifier (NOTIF-01), lisible par le service-role seulement |
| `financial_categories`, `financial_transactions`, `owner_contribution_schedules` | Module Finances                                                                              |
| `feedback_messages`, `feedback_votes`                                            | Forum de suggestions                                                                         |
| `public_page`, `public_page_images`                                              | Contenu de la page publique (lisible sans connexion)                                         |
| Bucket Storage `public-page-images`                                              | Photos de la page publique                                                                   |

**Fichiers SQL**

| Fichier                     | Rôle                                                                                                                                                                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `supabase/schema.sql`       | **Instantané de la production** (`supabase db dump --remote`) : tables, fonctions, triggers, policies RLS, plus le bucket Storage et ses policies. C'est la référence de l'état réel de la base                                 |
| `supabase/migrations/*.sql` | La base complète : `20261215000000_baseline.sql` (état de la production au 10/12/2026), puis les évolutions suivantes. Les 22 migrations d'avant la baseline sont archivées dans `supabase/migrations-archive/` (lecture seule) |

> ⚠️ `schema.sql` se lit, il ne s'exécute pas : une base se construit avec les migrations. Toute évolution passe par une **nouvelle migration**, puis `schema.sql` est régénéré (procédure dans l'en-tête du fichier).

**Workflow d'une évolution de base** :

1. `npm run supabase:check` : vérifie que le dossier est lié au bon projet.
2. Écrire `supabase/migrations/<AAAAMMJJHHMMSS>_<description>.sql`, puis l'essayer sur le Supabase local : `npm run local:reset` rejoue toutes les migrations, et `npm run dev:local` lance l'app dessus.
3. `npm run supabase:push:dry` pour voir ce qui sera appliqué, puis `npm run supabase:push` pour appliquer les migrations manquantes à la production. La CLI demande une confirmation avant d'appliquer. Ces scripts ajoutent `--remote` : sans lui, la CLI v3 vise une base locale (Docker).
4. `npm run supabase:migrations` : vérifie que local et distant sont alignés.
5. Régénérer `supabase/schema.sql` à partir de la production, et mettre à jour la ligne « Dernière migration incluse » de son en-tête. D'ici là, `npm run test:rls` applique lui-même les migrations plus récentes.

Projet Supabase lié : déclaré dans `package.json` (champ `supabase`), vérifiable avec `npm run supabase:check`.

---

## ⚡ Edge Functions

Le code de toutes les fonctions est versionné dans `supabase/functions/<nom>/index.ts` ; il est identique au code déployé (vérifié le 09/12/2026). Le code partagé est dans `supabase/functions/_shared/` : il n'importe que d'autres fichiers de ce dossier, ce qui permet à l'application de le réutiliser et à Vitest de le tester. Il contient les règles et les textes des notifications de location (`emailTemplates.ts`, `rentalPushMessages.ts`, `calendarEvent.ts`, `notificationFormat.ts`), que `src/` réexporte.

| Fonction                      | Rôle                                                                                                                                                                           | Appelée par                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `send-push`                   | Résout les destinataires, enregistre `user_notifications`, envoie le Web Push, purge les abonnements expirés                                                                   | Front (`pushService.ts`)                                                      |
| `send-email`                  | Filtre les destinataires selon leurs préférences et envoie via Brevo                                                                                                           | Front (`emailService.ts`)                                                     |
| `calendar-ics`                | Génère un fichier `.ics` à partir des paramètres de l'URL                                                                                                                      | Liens « Ajouter à l'agenda »                                                  |
| `notify-deploy`               | Push « nouvelle version » aux membres abonnés                                                                                                                                  | `ci.yml` après un changement de version sur `main` (secret `x-deploy-secret`) |
| `inactive-login-reminder`     | Email de relance aux membres inactifs qui acceptent les emails, 3 au plus par absence (seuil et délai entre relances configurables)                                            | `inactive-login-reminder.yml` (cron 08:00 UTC, secret `x-cron-secret`)        |
| `csp-report`                  | Journalise les violations de la CSP (directive, adresse bloquée et page, sans paramètres) ; n'écrit rien en base                                                               | Navigateurs, via `report-uri` dans `vercel.json`                              |
| `process-notification-outbox` | Traite la file `notification_outbox` : calcule les destinataires et messages de chaque événement, **sans rien envoyer** par défaut (modes `dry_run`, `test`, `live`, NOTIF-01) | `notification-outbox.yml` (toutes les heures, secret `x-outbox-secret`)       |

> ⚠️ Toutes les fonctions sont actuellement déployées avec `verify_jwt: false` : chacune doit donc contrôler elle-même l'appelant. C'est le cas : jeton de session + membre autorisé pour `send-push` et `send-email`, secret partagé pour `notify-deploy`, `inactive-login-reminder` et `process-notification-outbox`. `calendar-ics` et `csp-report` sont publiques par nature (lien d'agenda, rapport envoyé par le navigateur) et ne lisent ni n'écrivent la base. Les points restants sont suivis dans `ROADMAP.md`.

```bash
supabase functions list                          # état déployé (version, verify_jwt)
npm run supabase:deploy -- <nom-de-la-fonction>  # vérifier la liaison puis déployer une fonction
supabase functions download --use-api <nom>      # récupérer le code déployé (sans Docker)
```

---

## 🚀 Installation

**Prérequis** :

- Node.js 22 ou plus et npm 10 ou plus (la CI utilise Node 22) ;
- un projet Supabase ;
- la [CLI Supabase](https://supabase.com/docs/guides/cli) pour les migrations et les fonctions.

```bash
git clone https://github.com/GuillaumeBraillon/la-petite-maison.git
cd la-petite-maison
npm install
cp .env.example .env      # puis renseigner les valeurs
npm run dev               # http://localhost:5173
```

> ⚠️ Avec le `.env` standard, **`npm run dev` lit et écrit dans la base de production.** Pour tester sans risque, utilisez le Supabase local ci-dessous.

### Supabase local (tester sans toucher la production)

Il faut Docker ([OrbStack](https://orbstack.dev) ou Docker Desktop). Tout est dans `dev-local/`, séparé de la configuration de production (`supabase/`).

```bash
npm run local:start    # démarre Supabase dans Docker ; la première fois, crée la base (schéma de prod + données fictives)
npm run dev:local      # l'application sur cette base : http://localhost:5173
npm run local:reset    # recrée la base locale en rejouant les migrations (pour essayer une nouvelle migration)
npm run local:stop     # arrête Supabase (les données locales sont conservées)
npm run local:status   # état de Supabase local + aide-mémoire (comptes, mot de passe, adresses)
```

- Comptes : `admin@`, `validateur@`, `proprio@`, `proprio2@`, `famille@` et `attente@local.test`, avec le mot de passe `motdepasse` (« Utiliser une adresse email »). La connexion Google n'est pas disponible en local.
- Données fictives : `dev-local/supabase/seeds/10_demo_data.sql` (locations datées à partir d'aujourd'hui, catégories financières, un séjour payé).
- Studio (tables) : http://127.0.0.1:54423. Emails de connexion : http://127.0.0.1:54424 (rien n'est vraiment envoyé).
- Aucune notification ne peut partir : les fonctions serveur ne tournent pas en local, et l'app ne notifie pas depuis `localhost`.
- `npm run dev:local` lit `.env.localdb`, écrit par `local:start` ; `npm run dev` reste branché sur la production.

**Nouvelle base Supabase** :

1. Lier le dossier au nouveau projet, puis `supabase db push --remote` : la baseline et les migrations suivantes créent toute la base (tables, droits, policies, bucket Storage, catégories système et page publique).
2. Configurer les providers Auth (Google, email avec confirmation).
3. Déployer les Edge Functions et renseigner leurs secrets.

---

## ⚙️ Configuration

### Front (`.env`, variables Vite exposées au navigateur)

| Variable                   | Obligatoire | Description                                                     |
| -------------------------- | :---------: | --------------------------------------------------------------- |
| `VITE_SUPABASE_URL`        |     ✅      | URL du projet Supabase                                          |
| `VITE_SUPABASE_ANON_KEY`   |     ✅      | Clé publique (anon) du projet                                   |
| `VITE_VAPID_PUBLIC_KEY`    |     ✅      | Clé publique VAPID pour l'abonnement push                       |
| `VITE_DISABLE_PUSH_IN_DEV` |             | `true` pour ne pas envoyer de notifications depuis le dev local |
| `VITE_ENABLE_DEBUG_LOGS`   |             | `true` pour activer `logger.debug` en production                |

### Secrets des Edge Functions (`supabase secrets set …`)

| Secret                                                                                                                           | Utilisé par                   |
| -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`                                                                                      | Toutes (fournis par Supabase) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`                                                                         | `send-push`                   |
| `BREVO_API_KEY`, `EMAIL_SENDER_ADDRESS`, `EMAIL_SENDER_NAME`, `APP_URL`                                                          | `send-email`, relances        |
| `INACTIVE_REMINDER_CRON_SECRET`, `INACTIVE_REMINDER_DAYS`, `INACTIVE_REMINDER_COOLDOWN_DAYS`, `INACTIVE_REMINDER_LIMIT`          | `inactive-login-reminder`     |
| `NOTIFICATION_OUTBOX_SECRET` (même valeur que le secret GitHub)                                                                  | `process-notification-outbox` |
| `NOTIFICATION_OUTBOX_MODE` (facultatif : `dry_run` par défaut, `test` ou `live`), `NOTIFICATION_OUTBOX_TEST_EMAIL` (mode `test`) | `process-notification-outbox` |
| `NOTIFY_DEPLOY_SECRET` (même valeur que le secret GitHub)                                                                        | `notify-deploy`               |

Générer une paire de clés VAPID : `npx web-push generate-vapid-keys`.

### Secrets GitHub Actions

`SUPABASE_FUNCTIONS_URL`, `SUPABASE_ANON_KEY` et `NOTIFY_DEPLOY_SECRET` (notification de déploiement), `INACTIVE_REMINDER_CRON_SECRET` (relances), `NOTIFICATION_OUTBOX_SECRET` (file des notifications).

---

## 📜 Scripts npm

```bash
npm run dev                  # Serveur de développement Vite
npm run build                # tsc + build de production (dist/)
npm run preview              # Prévisualise le build
npm run tsc                  # Vérification des types
npm run lint                 # ESLint (aucun avertissement toléré)
npm test                     # Tests Vitest (fichiers *.test.ts et *.test.tsx dans src/)
npm run test:watch           # Tests en continu pendant le développement
npm run test:rls             # Tests des règles d'accès (RLS) sur un Postgres 17 jetable, sans toucher à la prod
npm run lint:fix             # ESLint avec correction automatique
npm run format               # Prettier (écriture)
npm run format:check         # Prettier (vérification, utilisé en CI)
npm run fix                  # format + lint:fix + tsc (lancé par le hook pre-commit)
npm run supabase:check       # Vérifie que le dossier est lié au bon projet Supabase
npm run supabase:link        # Lie le dossier au projet déclaré dans package.json
npm run supabase:migrations  # Vérifie la liaison puis liste les migrations distantes
npm run supabase:push:dry    # Vérifie la liaison puis simule l'application des migrations en production
npm run supabase:push        # Vérifie la liaison puis applique les migrations en production (avec confirmation)
npm run supabase:deploy -- calendar-ics  # Vérifie la liaison puis déploie une Edge Function en production
```

---

## 📐 Conventions de code

- **Nommage** : `snake_case` en base, `camelCase` dans l'app. Conversion **uniquement** dans `services/apiMappers.ts`.
- **Lectures et écritures** : `api.ts` pour les lectures, `apiCrud.ts` pour les écritures. Jamais de toast depuis ces deux fichiers.
- **Composants** : jamais de sous-composant défini dans le corps d'un autre. Composants en `const` fléchées, props typées.
- **TypeScript** strict : pas de `any` (utiliser `unknown`), paramètres inutilisés préfixés par `_`.
- **Textes** : les textes affichés à l'utilisateur vont dans `messageCatalog.ts` / `emailTemplates.ts`, les libellés de statut dans `rentalStatus.ts`.
- **Retours à l'utilisateur** :
  - `ToastContext` pour les retours d'action ;
  - `ErrorContext` pour les erreurs bloquantes ;
  - `ConfirmDialog` pour les actions destructives (jamais `window.confirm`).
- **Logs** : `logger` plutôt que `console.*`.
- **Styles** : Tailwind, pas de style inline.
- **Langue** : interface, commentaires, commits et changelogs en **français**.

Référence détaillée : [`.github/copilot-instructions.md`](.github/copilot-instructions.md). Guide pour les assistants IA : [`CLAUDE.md`](CLAUDE.md).

---

## 🚢 Release, CI/CD et déploiement

### Publier une version

1. Ajouter l'entrée technique `## [X.Y.Z] - date` en tête de `CHANGELOG.md`.
2. Ajouter l'entrée **utilisateur** avec le même numéro dans `WHATS_NEW.md`. Elle alimente la modale « Nouveautés ».
3. Committer. **Ne pas modifier la version de `package.json` à la main.**

### Hooks git (`.githooks/`)

Les hooks sont versionnés dans `.githooks/`. Pour que git les utilise, lancer une fois `npm run hooks:install` (`git config core.hooksPath .githooks`). Sans cette commande, git utilise les copies locales de `.git/hooks/`.

- **pre-commit** :
  - lance `npm run fix`, puis `git add -A` (**tous** les fichiers du dossier sont ajoutés au commit) ;
  - recopie la version du CHANGELOG dans `package.json` ;
  - **refuse le commit** si `WHATS_NEW.md` n'a pas d'entrée pour cette version.
- **post-commit** : crée le tag local `vX.Y.Z`.

### GitHub Actions

| Workflow                      | Déclencheur                    | Action                                                                                                       |
| ----------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `ci.yml`                      | push / PR sur `main`           | `format:check`, `tsc`, `lint`, `npm test`. Puis, sur `main`, appel de `notify-deploy` si la version a changé |
| `release.yml`                 | CI verte sur `main`            | Tag `vX.Y.Z` et GitHub Release pour chaque version du CHANGELOG qui n'en a pas encore (notes extraites)      |
| `inactive-login-reminder.yml` | cron quotidien / manuel        | Appel de `inactive-login-reminder` (mode dry-run disponible en manuel)                                       |
| `notification-outbox.yml`     | cron horaire / manuel          | Appel de `process-notification-outbox` (mode « à blanc », NOTIF-01)                                          |
| `rls-tests.yml`               | push / PR touchant `supabase/` | `npm run test:rls` dans l'image `postgres:17` (tests des règles d'accès, indépendant de la CI)               |

### Déploiement

- **Front** : Vercel déploie automatiquement chaque push sur `main`, une fois le check `test` de la CI réussi (Deployment Checks). Variables à configurer : celles du tableau [Front](#front-env-variables-vite-exposées-au-navigateur).
- **Base** : migrations à appliquer avec la CLI Supabase, après `npm run supabase:check`.
- **Fonctions** : `npm run supabase:deploy -- <nom>` (ex. `npm run supabase:deploy -- calendar-ics`). Sans nom, **toutes** les fonctions sont redéployées.

---

## 🐞 Débogage

- **Impersonation (dev uniquement)** : en `npm run dev`, un admin peut voir l'app avec les droits d'un autre membre, via le bandeau `DebugImpersonationBanner`. Le choix est mémorisé dans `localStorage` (`debug_impersonation_member_id`).
  - L'impersonation est **purement visuelle** : les requêtes partent avec la vraie session, donc la RLS s'applique toujours au compte réel.
- **Logs** : `logger.log` et `logger.warn` ne s'affichent qu'en dev. `logger.debug` peut être activé en production avec `VITE_ENABLE_DEBUG_LOGS=true`. `logger.error` est toujours actif.
- **Partage d'erreur** : les modales d'erreur proposent un bouton pour copier un rapport détaillé.

---

## 📄 Licence

Projet privé, destiné à un usage familial uniquement.
