# 🗺️ Feuille de route

> Suivi des évolutions issues de l'**audit du 9 décembre 2026** (version 0.3.59). L'audit du 31 août 2026 ([`projects/audit-la-petite-maison.md`](projects/audit-la-petite-maison.md)) est entièrement traité.
> Le détail des constats d'origine (preuves, impacts) est dans l'historique git de ce fichier, avant la version 0.3.115.

## Comment utiliser ce fichier

- Chaque sujet a un **identifiant** (`SEC-01`, `DATA-02`…), à citer dans les commits et le `CHANGELOG.md`.
- Un sujet terminé quitte « Reste à faire » et rejoint « Fait », avec sa version.
- Chaque version ajoute une ligne au [Journal](#-journal-des-évolutions) : `_à pousser_`, puis le tag `vX.Y.Z` une fois poussée.
- Un nouveau besoin ? Ajoutez une fiche dans « Reste à faire », avec l'identifiant suivant de sa famille.

Priorités : 🔴 sécurité · 🟠 données · 🟡 fiabilité et outillage · 🟢 qualité et UX. Effort : **S** (moins d'une demi-journée), **M** (1 à 2 jours), **L** (plus).

---

## 🚧 Reste à faire

| ID                    | Sujet                                                           | Prio | Effort | Bloqué par / condition                                |
| --------------------- | --------------------------------------------------------------- | ---- | ------ | ----------------------------------------------------- |
| [SEC-02](#sec-02)     | Rendre la CSP bloquante                                         | 🔴   | S      | Quelques jours de journaux sans violation de l'app    |
| [NOTIF-01](#notif-01) | Notifications envoyées par le serveur (inclut SEC-01 et SEC-06) | 🟡   | L      | Étapes 1-2 en 0.3.116 (« à blanc ») ; étape 3 ensuite |
| [DB-02](#db-02)       | Environnement de préproduction                                  | 🟡   | M      | Reporté (décision du 10/12)                           |
| [DB-01](#db-01)       | Migration « baseline » (migrations rejouables)                  | 🟡   | M      | DB-02                                                 |

### SEC-02

**Content Security Policy en mode bloquant** · 🔴 · Effort S

- Depuis 0.3.102, la CSP est envoyée en `Content-Security-Policy-Report-Only` (`vercel.json`) et les violations sont journalisées par l'Edge Function `csp-report`.
- Relevé du 10/12 (quelques heures) : aucune violation venant de l'app. Seules apparaissent la barre d'outils Vercel (`vercel.live`, visible uniquement par le compte Vercel) et les captures automatiques de Vercel (`pptr`).
- **À faire** : après quelques jours de journaux propres (`supabase logs --remote --service functions --search csp-violation`), renommer l'en-tête en `Content-Security-Policy`. Décider si la barre Vercel doit rester utilisable (ajouter `vercel.live`) ou être désactivée dans Vercel.

### NOTIF-01

**Les notifications partent du navigateur** · 🟡 · Effort L

- **Constat** :
  - Après chaque action, le navigateur cherche les destinataires, puis appelle `send-push` et `send-email` jusqu'à 4 fois chacun (10 à 11 requêtes pour une création). Si l'onglet ou la PWA se ferme juste après « Enregistrer », les notifications sont perdues.
  - Un membre autorisé peut encore choisir le contenu d'un email (`subject`, `htmlContent` : **reste de SEC-01**) ou d'un push (`memberEmails` avec un payload libre : **reste de SEC-06**) envoyé à d'autres membres.
- **Cible** :
  - trigger `AFTER INSERT/UPDATE/DELETE` sur `rentals` qui écrit l'événement dans une table `notification_outbox` (avec l'ancienne ligne, pour les suppressions) ;
  - Edge Function qui traite la file : destinataires, textes (`emailTemplates.ts` et messages push déplacés côté serveur), déduplication, nouvelles tentatives ;
  - `send-email` et `send-push` n'acceptent plus de contenu libre d'un membre ;
  - le contournement `isLocalEnv()` disparaît.
- **Démarche** (pas de test possible en prod sans notifier la famille) :
  - [x] **Étape 1, 0.3.116** : table `notification_outbox` et trigger `trg_rentals_enqueue_notification` (migration `20261214000000_notification_outbox.sql`). Un événement par création, changement de statut, clôture, paiement seul ou suppression, avec la copie de la location et l'auteur (`auth.uid()`). Aucun droit pour les membres ; une erreur de la file ne bloque jamais l'enregistrement d'une location. Fonction `claim_notification_outbox` : lots sans doublon, reprise après 5 minutes, abandon après 5 tentatives. Testé sur un Postgres 17 jetable.
  - [x] **Étape 2, 0.3.116** : Edge Function `process-notification-outbox` en mode « à blanc », appelée toutes les heures par `notification-outbox.yml` (secret `NOTIFICATION_OUTBOX_SECRET`). Elle calcule les destinataires avec `supabase/functions/_shared/rentalNotificationPlan.ts`, enregistre le plan dans `notification_outbox.result`, journalise un résumé sans email (`outbox-dry-run`), n'envoie rien, et purge les événements traités depuis plus de 30 jours. Un test compare ce plan à l'envoi actuel du navigateur, cas par cas (`rentalNotificationPlan.parity.test.ts`, 45 cas).
  - [x] **Mise en service, 10/12/2026** : migration appliquée (trigger et droits vérifiés dans le dump, `schema.sql` régénéré), secret `NOTIFICATION_OUTBOX_SECRET` créé dans Supabase et GitHub, fonction déployée (v1). Premier passage manuel OK (`claimed: 0`) ; refus vérifiés sans secret, avec un faux secret et avec un jeton forgé (401).
  - [ ] **Contrôle** : pendant quelques jours, comparer les journaux `outbox-dry-run` (types, nombre de destinataires) avec `send-push.received` et `send-email` `received`.
  - [ ] **Étape 3** : textes des push et des emails générés par la fonction (déplacer `PUSH_MESSAGES` et `emailTemplates.ts` dans `_shared`), envoi réel, déclenchement immédiat (appel de la fonction après chaque action, la tâche horaire restant en secours), puis suppression de l'envoi depuis le navigateur et du contenu libre dans `send-push` / `send-email`. ⚠️ Sans `isLocalEnv()`, une action faite en local notifiera la famille : prévoir un garde-fou (DB-02, ou marquage des actions locales).

### DB-02

**Pas d'environnement de préproduction** · 🟡 · Effort M

- Un seul projet Supabase (`prod`), utilisé aussi en développement local : chaque test local écrit en production. Les notifications sont coupées en local (`isLocalEnv()`), pas les écritures.
- **Correctif** : Supabase local (`supabase start`, nécessite Docker et DB-01) ou projet de staging, avec `"linkable": false` sur la prod dans `package.json`.
- Déjà possible sans préproduction : tester les règles d'accès (`npm run test:rls`, 0.3.118) et une migration sur un Postgres 17 jetable.

### DB-01

**Les migrations ne permettent pas de reconstruire la base** · 🟡 · Effort M

- Fait : `schema.sql` est un instantané fidèle de la production (0.3.60), régénéré après chaque migration ; fonctions héritées supprimées (0.3.115).
- **Reste** : les tables de base (`members`, `rentals`…) n'existent dans aucune migration et `seed.sql` (référencé par `config.toml`) est absent : `supabase db reset` est impossible.
- **Correctif** : `supabase/migrations/<horodatage>_baseline.sql` tiré de l'instantané, archivage des migrations existantes, puis `supabase migration repair` sur la production (écrit dans l'historique des migrations de la prod : à valider d'abord sur DB-02).

---

## ✅ Fait

| ID       | Sujet                                                                                                                              | Version(s)                        |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| SEC-01   | `send-email` authentifié, destinataires limités aux membres, un envoi par personne (phase 1 ; suite → NOTIF-01)                    | 0.3.61                            |
| SEC-02   | Liens des notifications limités aux chemins internes ; en-têtes de sécurité et CSP en observation                                  | 0.3.62, 0.3.102                   |
| SEC-03   | Inscription : impossible d'usurper l'email d'un autre                                                                              | 0.3.62                            |
| SEC-04   | Validateur : identité, rôle et statut Validateur des membres réservés à l'admin (D6)                                               | 0.3.64, 0.3.94                    |
| SEC-05   | `notify-deploy` protégé par un secret partagé avec la CI                                                                           | 0.3.63                            |
| SEC-06   | `send-push` durci (destinataires autorisés, envoi à tous réservé, anti-spam) ; purge des abonnements révoqués                      | 0.3.65, 0.3.103                   |
| SEC-07   | Confirmation d'email vérifiée active en production                                                                                 | 0.3.63                            |
| SEC-08   | Toutes les Edge Functions et le SQL versionnés                                                                                     | 0.3.60                            |
| SEC-09   | Emails échappés, gardes SQL non exécutables par `anon`, bucket limité, `.ics` assaini ; coordonnées visibles (D5)                  | 0.3.87, 0.3.91                    |
| DATA-01  | Plus de paiement enregistré à 0 €                                                                                                  | 0.3.66                            |
| DATA-02  | Fiche location toujours à jour après une action                                                                                    | 0.3.67                            |
| DATA-03  | Changement de statut conditionnel, sans notification en double                                                                     | 0.3.67                            |
| DATA-04  | Un champ vidé (notes, membre rattaché) est bien enregistré                                                                         | 0.3.68                            |
| DATA-05  | Un tarif à 0 € n'est plus recalculé à l'édition                                                                                    | 0.3.66                            |
| DATA-06  | Anti double clic (statut, paiement, vote) ; aucune notification depuis un poste local                                              | 0.3.67, 0.3.71                    |
| DATA-07  | Le formulaire n'envoie que les champs modifiés, jamais le paiement                                                                 | 0.3.70                            |
| DATA-08  | Revenus annulés à la suppression ou au refus ; suppression d'une location payée réservée aux validateurs (D3)                      | 0.3.69                            |
| DATA-09  | Avertissement de chevauchement de dates, sans blocage (D1)                                                                         | 0.3.68                            |
| DATA-10  | Déplacer une location confirmée la repasse en attente (D2)                                                                         | 0.3.68                            |
| FIN-01   | Une seule règle « montant dû » ; catégories système identifiées par un code                                                        | 0.3.81, 0.3.107                   |
| FIN-02   | Les colonnes du récapitulatif annuel s'additionnent au solde                                                                       | 0.3.80                            |
| FIN-03   | Échéancier verrouillé dès qu'un versement est reçu                                                                                 | 0.3.105                           |
| FIN-04   | Première échéance : aucun changement, versements libres (D7)                                                                       | décision                          |
| FIN-05   | Mouvements sans date signalés dans le Résumé                                                                                       | 0.3.73                            |
| FIN-06   | Dates à l'heure de Paris, électricité au centime, lecture paginée (plus de troncature à 1000)                                      | 0.3.72, 0.3.104                   |
| NOTIF-02 | 3 canaux et notification de l'auteur voulus (D4) ; email « remise en attente » aligné sur le push                                  | 0.3.97                            |
| NOTIF-03 | Push et email à chaque publication dans les Suggestions                                                                            | 0.3.98                            |
| OPS-01   | Tests : Vitest en CI, composants et hooks (React Testing Library), règles d'accès SQL sur un Postgres jetable (`npm run test:rls`) | 0.3.67, 0.3.114, 0.3.117, 0.3.118 |
| OPS-02   | CI sur Node 22, release après CI verte ; Vercel attend le check `test` de la CI avant de déployer                                  | 0.3.84, réglage Vercel du 10/12   |
| OPS-03   | Hooks git versionnés (`.githooks/`) ; `git add -A` conservé                                                                        | 0.3.85                            |
| OPS-04   | Entrée de changelog manquante ajoutée                                                                                              | 0.3.60                            |
| OPS-05   | Versions techniques : ni fenêtre « Nouveautés » ni notification                                                                    | 0.3.110                           |
| FE-01    | La page Finances garde son état lors d'un rafraîchissement                                                                         | 0.3.74                            |
| FE-02    | Le filtre propriétaire ne se réinitialise plus                                                                                     | 0.3.74                            |
| FE-03    | Une erreur = une seule fenêtre, avec « Envoyer l'erreur »                                                                          | 0.3.90                            |
| FE-04    | Rechargement automatique si la page Finances a changé après un déploiement                                                         | 0.3.74                            |
| FE-05    | Texte conservé en cas d'erreur dans les Suggestions                                                                                | 0.3.75                            |
| FE-06    | `App.tsx`, Finances et liste des mouvements découpés ; props séparées des types ; contexte de données partagé                      | 0.3.108 à 0.3.113                 |
| FE-07    | Code mort supprimé                                                                                                                 | 0.3.76                            |
| FE-08    | Conventions : textes centralisés, `logger`, `isLocalEnv` unique, snake_case dans les mappers                                       | 0.3.71, 0.3.77, 0.3.106           |
| PERF-01  | Page publique à la demande, toasts sans re-rendu global, vacances en cache, calculs mémoïsés                                       | 0.3.78, 0.3.79, 0.3.86            |
| PWA-01   | Bandeau « Nouvelle version », service worker sans `fetch`, icônes maskable                                                         | 0.3.93                            |
| A11Y-01  | Modales, Combobox au clavier, éléments activables au clavier, ARIA, toasts d'erreur                                                | 0.3.82                            |
| UX-01    | Bouton flottant « Nouvelle location » sur mobile                                                                                   | 0.3.83                            |
| UX-02    | Vue « Cartes / Tableau » des locations, tri et filtre par année                                                                    | 0.3.96                            |
| UX-03    | Aperçu avant publication et titres dans les Suggestions                                                                            | 0.3.99                            |
| UX-04    | Bouton « Proposer une idée » et filtre des catégories                                                                              | 0.3.101                           |

## ⚖️ Décisions prises

| ID  | Question                                                                    | Décision (10/12/2026)                                         | Sujet    |
| --- | --------------------------------------------------------------------------- | ------------------------------------------------------------- | -------- |
| D1  | Deux réservations peuvent-elles se chevaucher ?                             | Oui, avec un avertissement                                    | DATA-09  |
| D2  | Un membre peut-il déplacer une location déjà confirmée ?                    | Oui, elle repasse en attente                                  | DATA-10  |
| D3  | Qui peut supprimer une location payée ou terminée ?                         | Admins et validateurs ; un membre annule sa demande non payée | DATA-08  |
| D4  | Notifier l'auteur de sa propre action ? Un seul canal ?                     | Oui, et tous les canaux                                       | NOTIF-02 |
| D5  | Les membres voient-ils les coordonnées des autres ?                         | Oui, site familial                                            | SEC-09   |
| D6  | Un validateur peut-il changer un rôle ou donner le statut Validateur ?      | Non, réservé à l'admin                                        | SEC-04   |
| D7  | Première échéance d'un échéancier qui commence après le jour de versement ? | Aucun changement, versements libres                           | FIN-04   |

---

## 📓 Journal des évolutions

| Date       | Version | IDs traités                                 | Commit / PR | Notes                                                                                                                                                                                                                                                        |
| ---------- | ------- | ------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-10 | 0.3.118 | OPS-01 (terminé)                            | _à pousser_ | Tests SQL des règles d'accès (61 vérifications) sur Postgres 17 jetable ; workflow rls-tests.yml.                                                                                                                                                            |
| 2026-12-10 | 0.3.117 | OPS-01 (suite)                              | `v0.3.117`  | Tests du formulaire de location, de la fiche et du calendrier (26 tests).                                                                                                                                                                                    |
| 2026-12-10 | 0.3.116 | NOTIF-01 (étapes 1-2)                       | `v0.3.116`  | File notification_outbox + trigger ; process-notification-outbox à blanc (horaire) ; plan des destinataires partagé et testé contre l'envoi actuel.                                                                                                          |
| 2026-12-10 | 0.3.115 | DB-01 (nettoyage)                           | `v0.3.115`  | Suppression des 4 fonctions SQL héritées `get_current_member_*`.                                                                                                                                                                                             |
| 2026-12-10 | 0.3.114 | OPS-01 (partiel)                            | `v0.3.114`  | Tests de composants et hooks (RTL + jsdom) : useRentalModals, FinancialTabs, saisie rapide ; garde locale sur la demande d'accès.                                                                                                                            |
| 2026-12-10 | 0.3.113 | FE-06                                       | `v0.3.113`  | Contexte de données partagé ; mise à jour locale des locations au lieu du rechargement complet.                                                                                                                                                              |
| 2026-12-10 | 0.3.112 | FE-06 (partiel), OPS-05                     | `v0.3.112`  | types.ts séparé des props (componentProps.ts) ; anciennes nouveautés sans intérêt passées en versions techniques.                                                                                                                                            |
| 2026-12-10 | 0.3.111 | FE-06 (partiel)                             | `v0.3.111`  | FinancialTransactionList découpée ; lignes préparées une fois pour tableau et cartes (testé).                                                                                                                                                                |
| 2026-12-10 | 0.3.110 | OPS-05                                      | `v0.3.110`  | Versions techniques : ni fenêtre Nouveautés ni notification ; notification jugée sur tout le push.                                                                                                                                                           |
| 2026-12-10 | 0.3.109 | FE-06 (partiel)                             | `v0.3.109`  | FinancialsPage découpée (hook d'actions, onglet Mouvements, onglets, calculs de période testés).                                                                                                                                                             |
| 2026-12-10 | 0.3.108 | FE-06 (partiel)                             | `v0.3.108`  | App.tsx découpé en hooks (session, données, navigation, impersonation) ; liens d'email testés.                                                                                                                                                               |
| 2026-12-10 | 0.3.107 | FIN-01                                      | `v0.3.107`  | Code fixe des catégories système (trigger, policies, app) ; migration appliquée le 10/12/2026.                                                                                                                                                               |
| 2026-12-10 | 0.3.106 | FE-08                                       | `v0.3.106`  | Conversions snake_case regroupées dans les mappers (connexion, notifications, push, finances, page publique).                                                                                                                                                |
| 2026-12-10 | 0.3.105 | FIN-03                                      | `v0.3.105`  | Échéanciers verrouillés après un versement reçu (app + trigger) ; migration appliquée le 10/12/2026.                                                                                                                                                         |
| 2026-12-10 | 0.3.104 | FIN-06                                      | `v0.3.104`  | Électricité au centime (contrainte + arrondi) et lecture paginée ; migration appliquée le 10/12/2026.                                                                                                                                                        |
| 2026-12-10 | 0.3.103 | SEC-06                                      | `v0.3.103`  | Purge des abonnements push des membres désactivés (trigger) ; migration appliquée.                                                                                                                                                                           |
| 2026-12-10 | 0.3.102 | SEC-02                                      | `v0.3.102`  | CSP en Report-Only + en-têtes de sécurité ; fonction `csp-report` déployée.                                                                                                                                                                                  |
| 2026-12-10 | 0.3.101 | UX-04                                       | `v0.3.101`  | Suggestions repensées : bouton « Proposer une idée » en haut, choix de la catégorie dans le formulaire, barre de filtre, toutes les catégories par défaut (demandes du 10/12).                                                                               |
| 2026-12-10 | 0.3.100 | —                                           | `v0.3.100`  | Cœur de vote des Suggestions calé en haut de la carte (retour du 10/12).                                                                                                                                                                                     |
| 2026-12-10 | 0.3.99  | UX-03                                       | `v0.3.99`   | Bouton « Écrire / Aperçu » dans les Suggestions et la page publique, titres `#` à `###` (demandes du 10/12).                                                                                                                                                 |
| 2026-12-10 | 0.3.98  | NOTIF-03                                    | `v0.3.98`   | Push et email à chaque publication dans les Suggestions (demande du 10/12) ; migration appliquée, `send-push` déployé.                                                                                                                                       |
| 2026-12-10 | 0.3.97  | NOTIF-02                                    | `v0.3.97`   | Email « remise en attente » aux validateurs et propriétaires ; repli « membre inconnu » après une seconde tentative.                                                                                                                                         |
| 2026-12-10 | 0.3.96  | UX-02                                       | `v0.3.96`   | Bouton « Cartes / Tableau » sur la page Locations (demande du 10/12), choix mémorisé.                                                                                                                                                                        |
| 2026-12-10 | 0.3.95  | —                                           | `v0.3.95`   | Dates réelles comparées au jour et nuits comptées en jours calendaires (app + `auto_rental_price`, migration à appliquer).                                                                                                                                   |
| 2026-12-10 | 0.3.94  | SEC-04 / D6                                 | `v0.3.94`   | Rôle et statut Validateur réservés à l'admin (UI + migration à appliquer) ; D4 tranché.                                                                                                                                                                      |
| 2026-12-10 | 0.3.93  | PWA-01                                      | `v0.3.93`   | Bandeau « Mettre à jour » (`version.json`), `sw.js` sans gestionnaire `fetch`, icônes maskable dédiées.                                                                                                                                                      |
| 2026-12-10 | 0.3.92  | SEC-09                                      | `v0.3.92`   | Script `supabase:deploy` ; `schema.sql` régénéré après la migration de durcissement, SEC-09 terminé.                                                                                                                                                         |
| 2026-12-10 | 0.3.91  | SEC-09                                      | `v0.3.91`   | Migration de durcissement et `calendar-ics` corrigée, à appliquer par l'utilisateur ; D7/FIN-04 tranché sans changement.                                                                                                                                     |
| 2026-12-10 | 0.3.90  | FE-03                                       | `v0.3.90`   | Une erreur = une seule fenêtre (`ErrorModal`) avec un grand bouton « Envoyer l'erreur » ; D5 et OPS-03 tranchés (aucun changement de code).                                                                                                                  |
| 2026-12-10 | 0.3.89  | PERF-01 (suite)                             | `v0.3.89`   | Vacances scolaires : début au bon jour (samedi), fin la veille de la reprise.                                                                                                                                                                                |
| 2026-12-10 | 0.3.88  | —                                           | `v0.3.88`   | Finances : le membre qui loue est affiché, puis son propriétaire (retour de test).                                                                                                                                                                           |
| 2026-12-10 | 0.3.87  | SEC-09 (partiel)                            | `v0.3.87`   | `escapeHtml` dans les templates email (HTML seulement).                                                                                                                                                                                                      |
| 2026-12-10 | 0.3.86  | PERF-01                                     | `v0.3.86`   | `useMemo` sur le calendrier, les statistiques et les liens calendrier des cartes ; suivi de l'audit d'août mis à jour.                                                                                                                                       |
| 2026-12-10 | 0.3.85  | OPS-03 (partiel)                            | `v0.3.85`   | Hooks copiés dans `.githooks/` + `npm run hooks:install` ; correctif `pipefail` du workflow de release.                                                                                                                                                      |
| 2026-12-10 | 0.3.84  | OPS-02                                      | `v0.3.84`   | CI sur Node 22 sans `--legacy-peer-deps` ; release après CI verte (`workflow_run`), une release par version manquante.                                                                                                                                       |
| 2026-12-10 | 0.3.83  | UX-01                                       | `v0.3.83`   | Bouton flottant « Nouvelle location » dans le calendrier sur mobile (`FloatingActionButton`).                                                                                                                                                                |
| 2026-12-10 | 0.3.82  | A11Y-01                                     | `v0.3.82`   | Modale (pile, focus, Escape), Combobox au clavier, cartes et jours activables au clavier, `aria-current` / `aria-pressed`, toasts d'erreur en `role="alert"`.                                                                                                |
| 2026-12-10 | 0.3.81  | FIN-01 (partiel)                            | `v0.3.81`   | `getRentalAmountDue` (règle du trigger) utilisé partout ; test de parité TS/SQL du tarif automatique. Reste : catégories système identifiées par leur nom.                                                                                                   |
| 2026-12-10 | 0.3.80  | FIN-02                                      | `v0.3.80`   | Colonne « Versements » du récap annuel sur la date de transaction (`contributionIncomeCents`) ; les colonnes s'additionnent au solde.                                                                                                                        |
| 2026-12-10 | 0.3.79  | PERF-01 (partiel)                           | `v0.3.79`   | Vacances scolaires : une requête `group_by`, cache `localStorage` 7 jours, promesse partagée.                                                                                                                                                                |
| 2026-12-10 | 0.3.78  | PERF-01 (partiel)                           | `v0.3.78`   | Contexte des toasts scindé (actions mémoïsées / liste) ; `PublicPage` en lazy ; import nommé de la version.                                                                                                                                                  |
| 2026-12-10 | 0.3.77  | FE-08 (partiel)                             | `v0.3.77`   | Textes de toast centralisés dans `messageCatalog`, statuts lus depuis `rentalStatus.ts`, `logger` au lieu de `console.error`. Reste : snake_case hors mappers.                                                                                               |
| 2026-12-10 | 0.3.76  | FE-07                                       | `v0.3.76`   | Suppression du code mort listé (hook, exports, constante du service worker, appel de hook inutile, doublon `handleSignOut`).                                                                                                                                 |
| 2026-12-10 | 0.3.75  | FE-05                                       | `v0.3.75`   | Les formulaires des Suggestions ne vident la saisie qu'en cas de succès (handlers qui renvoient un booléen).                                                                                                                                                 |
| 2026-12-10 | 0.3.74  | FE-01, FE-02, FE-04                         | `v0.3.74`   | Finances : chargement plein écran au premier chargement seulement ; filtre propriétaire stable ; `importWithReload` pour le chunk Finances.                                                                                                                  |
| 2026-12-10 | 0.3.73  | FIN-05                                      | `v0.3.73`   | Encart « mouvements sans date » dans le Résumé des Finances (`UndatedTransactionsNotice`), masqué s'il n'y en a aucun.                                                                                                                                       |
| 2026-12-10 | 0.3.72  | FIN-06 (partiel)                            | `v0.3.72`   | `isInPeriod` et dates « Retiré le » / nom du `.ics` à l'heure de Paris (`toParisDateString`) ; total arrondi au centime (`computeRentalTotal`). FIN-04 → décision D7.                                                                                        |
| 2026-12-10 | 0.3.71  | DATA-06, FE-08 (partiel)                    | `v0.3.71`   | Garde `isLocalEnv()` sur la notification de paiement ; garde double clic sur le vote ; `isLocalEnv` centralisé dans `utils/env.ts`.                                                                                                                          |
| 2026-12-10 | 0.3.70  | DATA-07                                     | `v0.3.70`   | Le formulaire n'envoie que les champs modifiés, jamais le paiement (`buildRentalChanges`) ; aucun appel si rien n'a changé.                                                                                                                                  |
| 2026-12-10 | 0.3.69  | DATA-08                                     | `d2be164`   | Revenus annulés à la suppression ou au refus d'une location payée ; suppression d'une location payée ou terminée réservée aux validateurs (D3). Migration appliquée.                                                                                         |
| 2026-12-10 | 0.3.68  | DATA-04, DATA-09, DATA-10                   | `6be32e1`   | Vider le membre rattaché ou les notes envoie `null` ; champ « Famille & Amis » figé en modification pour les profils restreints. D1 : alerte de chevauchement. D2 : déplacer une location confirmée la repasse en attente (migration appliquée et vérifiée). |
| 2026-12-10 | 0.3.67  | OPS-01, DATA-02, DATA-03, DATA-06 (partiel) | `153e881`   | Vitest + CI ; fiche relue depuis la liste ; update de statut conditionnel ; garde anti double clic ; projection des locations terminées alignée sur le trigger.                                                                                              |
| 2026-12-10 | 0.3.66  | DATA-01, DATA-05                            | `283bf02`   | Paiement : repli tarif + électricité dans le trigger, total final à l'enregistrement, bouton limité aux locations terminées. Tarif 0 € conservé à l'édition. Migration appliquée et vérifiée ; aucun paiement existant à rattraper.                          |
| 2026-12-10 | 0.3.65  | SEC-06                                      | `870cff8`   | `send-push` : destinataires autorisés uniquement, ciblage par ID et envoi à tous restreints, plus d'oracle d'emails, anti-spam des demandes d'accès. Déployé (v20) et vérifié.                                                                               |
| 2026-12-10 | 0.3.64  | SEC-04                                      | `cc549cb`   | Validateur : `auth_user_id` et email d'un membre autorisé figés (garde RLS + formulaire). Promotion de rôle conservée (D6). Migration appliquée et vérifiée le 10/12.                                                                                        |
| 2026-12-10 | 0.3.63  | SEC-07                                      | `3a43b07`   | Vérification : confirmation d'email activée en production (`mailer_autoconfirm: false`). Aucun changement de code.                                                                                                                                           |
| 2026-12-10 | 0.3.63  | SEC-05                                      | `3a43b07`   | `notify-deploy` protégé par un secret partagé avec la CI. Secrets en place, refus vérifiés (401), envoi CI confirmé (10/10).                                                                                                                                 |
| 2026-12-09 | 0.3.62  | SEC-03                                      | `1ab53f3`   | Policy d'insertion de la demande d'accès : identifiant ET email de session. `createMember` ne fusionne qu'avec une demande en attente. Migration appliquée le 10/12 (vérifiée), aucune fiche usurpée en base.                                                |
| 2026-12-09 | 0.3.62  | SEC-02                                      | `1ab53f3`   | URL des notifications limitées aux chemins internes (`send-push`, app, service worker) + validation du payload. CSP reportée. `send-push` déployé (v17), base saine (0 lien externe).                                                                        |
| 2026-12-09 | 0.3.61  | SEC-01 (phase 1)                            | `a8635e8`   | `send-email` : authentification, destinataires limités aux membres, un envoi par destinataire, validation. Déployé (v9), tests de refus OK.                                                                                                                  |
| 2026-12-09 | 0.3.61  | —                                           | `34446b2`   | Emails activés par défaut (opt-out) : migration + formulaires. Demande métier (public de retraités). Migration appliquée en prod le 09/12 (vérifiée : défaut `true`, `schema.sql` identique au dump).                                                        |
| 2026-12-09 | 0.3.60  | SEC-08, DB-01 (partiel), OPS-04             | `b41a795`   | Synchronisation local ↔ Supabase : 5 Edge Functions versionnées (identiques au déployé), `schema.sql` remplacé par l'instantané de prod. Découverte : `verify_jwt: false` sur toutes les fonctions (SEC-01).                                                 |
