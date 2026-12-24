# Journal des modifications (Changelog)

Toutes les modifications notables de ce projet seront documentées dans ce fichier.

Le format est basé sur [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
et ce projet respecte le [Versionnage Sémantique](https://semver.org/spec/v2.0.0.html).

## [0.3.137] - 2026-12-24

### Ajouté

- **Tableau de bord : « Budget total » de l'année**, pour la maison et pour chaque propriétaire (`calculateRentalBudget`). Il additionne les montants dus des locations confirmées et terminées, payées ou non. Il est placé après « Prochain séjour ».

### Modifié

- « Total locations » inclut l'écart entre le tarif et un total saisi à la main, comme la part location créée au paiement : locations + électricité = budget total.
- « Total locations » et « Coût électrique » suivent la même règle que les Finances : un séjour à cheval sur deux années est réparti au nombre de nuits (ROADMAP FIN-07).

### Tests

- `DashboardStats.test.tsx`, et `calculateRentalBudget` dans `financialCalculations.test.ts`.

## [0.3.136] - 2026-12-24

### Modifié

- **Finances : une location compte pour l'année du séjour, pas pour celle du paiement** (ROADMAP FIN-07, décision D9). La règle vaut pour les montants attendus et reçus, le solde, le solde cumulé, le récapitulatif mensuel (mois d'arrivée) et l'onglet Mouvements. Les mouvements enregistrés ne changent pas ; le paiement d'une location supprimée garde sa date.
- **Séjour à cheval sur deux années** : le montant est réparti au nombre de nuits (`utils/rentalBudget.ts`), la nuit du 31 décembre comptant pour l'année qui se termine. La répartition est affichée dans « Locations à venir » et dans les mouvements.

### Tests

- `rentalBudget.test.ts`, et cas « Nouvel An » dans `financialCalculations.test.ts` et `financialTransactionList.test.ts`.

## [0.3.135] - 2026-12-24

### Ajouté

- **Envoi des notifications par le serveur, à blanc par défaut** (ROADMAP NOTIF-01, étape 3b ; AUDIT I5) : `process-notification-outbox` sait envoyer les messages de la file par `send-push` et `send-email`. Le secret `NOTIFICATION_OUTBOX_MODE` choisit entre `dry_run` (par défaut et pour toute valeur inconnue : rien ne part), `test` (tout part vers le seul membre `NOTIFICATION_OUTBOX_TEST_EMAIL`, avec un préfixe) et `live`. Sans ce secret, rien ne change : le navigateur envoie toujours les notifications.
- Après un échec, seuls les envois manquants sont refaits. Un événement de plus de 24 h, ou commencé en mode test, n'est jamais envoyé à la famille.

### Tests

- `notificationDispatch.test.ts` : choix du mode, destinataire unique du mode test, reprise après un échec, événements écartés.

## [0.3.134] - 2026-12-24

### Sécurité

- **Outils de développement** (AUDIT M20) : Vite 5 → 8, `@vitejs/plugin-react` 4 → 6, Vitest 3 → 5, jsdom 26 → 31. `npm audit` ne signale plus aucune alerte. jsdom demande Node 22.22.2 ou plus récent.
- Les navigateurs pris en charge ne changent pas : les cibles de Vite 5 sont gardées dans `vite.config.ts`, car celles de Vite 8 excluent des téléphones plus anciens.

### Tests

- Serveur de développement et app compilée essayés dans Chrome sur la base locale, avec la CSP bloquante pour l'app compilée : connexion, toutes les pages, création d'une location, page de présentation.

## [0.3.133] - 2026-12-24

### Sécurité

- **Dépendances** (AUDIT M20) : `npm audit fix` et mise à jour de `typescript-eslint` (8.56 → 8.77), sans changement de version majeure des paquets déclarés. Les alertes passent de 23 à 7, dont aucune dans le code livré aux utilisateurs. Les 7 restantes demandent une version majeure de Vite, Vitest ou jsdom.

### Documentation

- `README.md` (AUDIT M17, M19) : défauts déjà corrigés retirés, montants en `numeric(12,2)`, secret `NOTIFICATION_OUTBOX_SECRET`, calcul du taux d'occupation.
- `.github/copilot-instructions.md` (AUDIT M18) : les copies périmées des types et du schéma SQL sont remplacées par des renvois vers `types.ts`, `dbTypes.ts` et `schema.sql` ; écrans et suppressions décrits tels qu'ils sont.

## [0.3.132] - 2026-12-24

### Corrigé

- **Autoriser un membre « Famille & Amis »** (AUDIT M11) : le propriétaire parent est obligatoire. Sans lui, le membre pouvait se connecter mais ne pouvait rien réserver. Une fiche sans accès peut toujours être enregistrée sans propriétaire.
- **Suppressions refusées par la base** (AUDIT M12) : elles sont signalées pour les versements récurrents, les photos de la page publique et les suggestions, au lieu d'être annoncées comme réussies (`deleteRowOrThrow`). Le fichier d'une photo n'est retiré qu'une fois sa ligne supprimée.
- **Notifications non lues** (AUDIT M13) : elles sont comptées en base, et non plus parmi les 8 dernières. « Tout marquer lu » fonctionne aussi quand les non lues sont plus anciennes.
- **Recherche d'un membre par email** (AUDIT M14) : comparaison exacte. Un `_` dans une adresse n'est plus traité comme un joker.
- **Compteur de la page Membres** (AUDIT M15) : il suit la liste filtrée (« 1 membre sur 3 »).

### Tests

- 7 tests : suppressions refusées, propriétaire obligatoire, compteurs. Total : 513 tests.

## [0.3.131] - 2026-12-24

### Corrigé

- **Inscription** (AUDIT M1) : si la création du compte échoue, le formulaire et la saisie restent affichés.
- **Versements récurrents** (AUDIT M2) : un rechargement des membres pendant la saisie n'efface plus le formulaire.
- **Rechargements inutiles** (AUDIT M3) : membres et locations sont chargés une fois par compte, et non à chaque nouvelle session. Au retour sur l'app, ils sont relus s'ils datent de plus d'une minute. La dernière connexion est enregistrée une fois par heure au plus.
- **Erreurs** (AUDIT M4) : le détail et le code des erreurs Supabase ne sont plus perdus (`buildAppError`, nouveau `getErrorMessage`).
- **Textes** (AUDIT M5, M6) : vouvoiement et accents (connexion, tableau de bord, email de confirmation, événement d'agenda). Les erreurs de connexion courantes sont en français (`authErrors.ts`).
- **Formulaire de location** (AUDIT M7, M8) : champs « Arrivée » et « Départ », avec le jour en toutes lettres dessous. Vider une date ne provoque plus d'erreur. « Votre demande sera soumise… » n'apparaît qu'à la création.
- **Compteurs du tableau de bord** (AUDIT M9) : un clic ouvre les locations de l'année du compteur. Depuis le menu, la page Locations s'ouvre bien sur l'année en cours ; elle montrait toutes les années.
- **Annulation d'un paiement** (AUDIT M10) : la ligne « Payé le… » est retirée des notes, sauf si elle a été complétée à la main.

### Tests

- 19 tests, dont `LoginView`, `OwnerContributionScheduleModal`, `useAppData`, `useAuthSession`, `RentalsPage` et `appError`. Total : 506 tests.

## [0.3.130] - 2026-12-23

### Sécurité

- **Politique de sécurité du contenu (CSP) bloquante** (ROADMAP SEC-02, AUDIT I10) : `vercel.json` envoie `Content-Security-Policy` au lieu de `Content-Security-Policy-Report-Only`. Les sources autorisées ne changent pas, et les violations restent envoyées à `csp-report`.
- Vérifications : aucune violation venant de l'app dans les journaux des dernières 24 heures (Supabase ne garde pas les précédents) ; app compilée ouverte dans Chrome avec la CSP bloquante et des données fictives, sans violation (connexion, page de présentation, tableau de bord, calendrier, locations, membres, suggestions, finances).
- La barre d'outils Vercel (`vercel.live`) n'est pas autorisée : elle ne s'affiche plus sur le site.

## [0.3.129] - 2026-12-23

### Corrigé

- **Appareil partagé** (AUDIT I7) : se déconnecter désabonne cet appareil des notifications push, sans toucher aux autres appareils du membre. Le désabonnement ne bloque jamais la déconnexion (3 secondes au plus). Si l'abonnement du navigateur appartient encore au compte précédent, il est remplacé au moment d'activer les notifications.
- **Panne réseau au démarrage** (AUDIT I8) : l'app affiche « Connexion impossible » avec un bouton « Réessayer », au lieu de « Un administrateur doit maintenant autoriser votre accès ». La vérification reprend seule au retour du réseau. L'échec de la mise à jour de la dernière connexion n'ouvre plus de fenêtre d'erreur.
- **Photos de la page publique** (AUDIT I11) : bouton de suppression toujours visible (il était invisible sur mobile, mais actif), confirmation avant suppression, message en cas d'échec.

### Tests

- 13 tests : `pushNotifications.test.ts`, `useAuthorization.test.tsx`, `PublicPageImageGrid.test.tsx`. Total : 487 tests.

## [0.3.128] - 2026-12-23

### Corrigé

- **Autoriser un membre, ou retirer son accès, enregistre tout le formulaire** (AUDIT I2). Le rôle, le statut Validateur, le propriétaire parent, l'email et l'adresse modifiés juste avant étaient perdus. L'email de bienvenue cite le propriétaire réellement enregistré.
- **Case « Accès autorisé »** : si l'enregistrement échoue, elle garde l'état réel au lieu de rester cochée.
- **« Créer et autoriser »** : création et autorisation en une seule écriture. L'email d'un membre déjà autorisé est refusé, au lieu d'écraser sa fiche.
- **Emails des membres toujours en minuscules** (AUDIT I9) : avec une majuscule, l'email de bienvenue et les notifications n'étaient pas envoyés, sans alerte.

### Base de données

- Migration `20261223180000_lowercase_member_emails.sql`, **à appliquer à la production** (`npm run supabase:push`) : met en minuscules les emails déjà enregistrés. Aucun changement de schéma.

### Tests

- `MembersPage.test.tsx` (6 tests) et un test du mapper. Total : 474 tests.

## [0.3.127] - 2026-12-23

### Corrigé

- **Relances d'inactivité** (AUDIT I6), fonction `inactive-login-reminder` **à redéployer** :
  - un membre qui a désactivé les emails n'est plus relancé ;
  - 3 relances au plus par absence, au lieu d'une chaque semaine sans fin. Le nombre se déduit de la durée d'absence, sans migration ;
  - textes accentués, et indication pour ne plus recevoir d'emails ;
  - un email non remis (`sent: 0`) compte comme un échec, au lieu d'être noté comme envoyé.
- **Carte membre** : « Prochaine relance inactivité » n'apparaît plus pour un membre qui refuse les emails.

### Sécurité

- **Plus aucune adresse dans la réponse des relances** : le dépôt est public, donc les journaux de ses workflows aussi. La fonction ne renvoie que des identifiants de membres.

### CI

- Échecs visibles (AUDIT I12) : `--fail-with-body` sur les appels des relances et de `notify-deploy`, réponse 502 si une relance échoue. Un échec de la notification de déploiement est signalé sans bloquer la release.
- Le build de production est vérifié avant la mise en ligne.

### Tests

- Règles et texte des relances déplacés dans `_shared/inactiveReminder.ts`, avec 7 tests. Total : 467 tests.

## [0.3.126] - 2026-12-23

### Corrigé

- **Mouvement dont la catégorie est désactivée** (AUDIT I3) : il peut être supprimé, et le modifier ne change plus sa catégorie sans prévenir. Elle reste affichée avec la mention « (désactivée) ».
- **Propriétaire dont l'accès est retiré** (AUDIT I4) : son échéancier peut être arrêté, ses mouvements corrigés ou supprimés, et ses locations déjà payées supprimées.
- **Total périmé** (ROADMAP DATA-13) : quand un non-validateur change les dates ou le nombre de personnes, le total déjà enregistré est vidé (trigger `trg_rentals_reset_total`).
- **Location terminée ou payée** (décision D8, ROADMAP DATA-13) : la RLS applique la même règle que l'application, seules les notes restent modifiables pour un non-validateur.

### Base de données

- Migration `20261223120000_settled_rentals_and_finance_guards.sql`, **à appliquer à la production** (`npm run supabase:push`), puis régénérer `schema.sql`. Elle ne modifie aucune donnée existante.

### Tests

- `npm run test:rls` applique aussi les migrations plus récentes que `schema.sql` (ligne « Dernière migration incluse » de son en-tête), pour les tester avant la production. Total : 83 vérifications RLS et 460 tests Vitest.

## [0.3.125] - 2026-12-23

### Corrigé

- **Un propriétaire non validateur ou un membre Famille & Amis peut de nouveau changer les dates et le nombre de personnes de sa demande** (AUDIT C1, ROADMAP DATA-11). Le formulaire envoyait aussi le total recalculé, que la RLS refuse. `restrictRentalEdit` ne laisse passer que les champs autorisés par `restricted_rental_update_is_safe`, avec le tarif automatique dès que le séjour change. L'électricité et les dates réelles sont désactivées pour ces profils.
- **Le total suit l'électricité et le tarif** (AUDIT I1, ROADMAP DATA-12). Un total enregistré n'est considéré comme saisi à la main que si la location est terminée et s'il diffère de « tarif + électricité ». Un ancien total est recalculé quand la location est terminée depuis le formulaire.

### Modifié

- **Location terminée ou payée : seules les notes restent modifiables pour un profil non validateur** (décision D8). La règle est appliquée par l'application ; la RLS reste à aligner (ROADMAP DATA-13).

### Documentation

- Nouvel audit dans `AUDIT.md`. L'ancien, `projects/audit-la-petite-maison.md`, est supprimé (il reste dans l'historique git).

## [0.3.124] - 2026-12-10

### Modifié

- **CSP : photo de profil servie par `homeassistant.maison.guillaumebraillon.fr` autorisée** (ROADMAP SEC-02). C'était le seul blocage venant de l'app dans les journaux `csp-violation` du 10/12. Sans cet ajout, la photo de profil d'un compte ne s'afficherait plus une fois la CSP rendue bloquante. L'hôte est ajouté à `img-src` dans `vercel.json`, et la liste des sources est mise à jour dans `.github/copilot-instructions.md`.

## [0.3.123] - 2026-12-10

### Modifié

- **Notifications : le serveur sait écrire les messages** (ROADMAP NOTIF-01, étape 3a, toujours « à blanc »).
  - Les textes des notifications de location sont désormais dans `supabase/functions/_shared/`, partagés entre l'application et les Edge Functions. L'application les réexporte, donc rien ne change pour elle :
    - `notificationFormat.ts` : dates, nuits, montants ;
    - `rentalPushMessages.ts` : `PUSH_MESSAGES.rental`, messages de statut et de clôture ;
    - `emailTemplates.ts` ;
    - `calendarEvent.ts` : liens Google Agenda et .ics.
  - Nouveau `rentalNotificationContent.ts` : le message de chaque envoi prévu par le plan, pour chaque audience. Il couvre le titre et le texte des push (avec « … par Marie Dupont. », sauf pour l'auteur lui-même), ainsi que le sujet, le HTML et le texte des emails, liens d'agenda compris.
  - `process-notification-outbox` calcule ces messages et les enregistre dans `notification_outbox.result` (`messages` : texte des push, sujet et texte des emails). Elle n'envoie toujours rien. Ses journaux indiquent `messagesReady` et `missingMessages`.
  - Le nom de l'auteur suit la même règle que le navigateur : nom complet, sinon libellé, sinon début de l'email.
- **Dates des notifications à l'heure de Paris, quel que soit le fuseau de l'appareil.** Le serveur tourne en UTC : sans cela, une arrivée le 5 juillet à 0 h 30 se serait affichée « 04/07 ». Rien ne change pour un appareil réglé sur l'heure française.

### Tests

- `rentalNotificationPlan.parity.test.ts` compare désormais les messages complets, au caractère près, et non plus seulement les destinataires. Il couvre :
  - 4 auteurs : aucun, membre Famille & Amis, admin, propriétaire ;
  - 5 locations, dont des dates réelles, de l'électricité, un total saisi et une arrivée à 0 h 30 ;
  - tous les événements.
  - Total : 200 cas, contre 45 avant.
- Contrôles du déplacement :
  - les 606 messages (333 push, 273 emails) produits par le navigateur sont identiques avant et après le déplacement des textes ;
  - parcours de l'app sur le Supabase local avec les 6 comptes : aucune erreur ;
  - messages calculés en UTC à partir de vraies lignes de la file (Supabase local) : corrects.
- Total : 448 tests.

### À déployer

- `npm run supabase:deploy -- process-notification-outbox` (aucune migration).

## [0.3.122] - 2026-12-10

### Corrigé

Contrôle de non-régression après les évolutions de la ROADMAP :

- relecture des 49 sujets « Fait » ;
- comparaison du code déployé (fonctions, schéma, migrations, secrets) avec le dépôt ;
- parcours de l'app sur le Supabase local avec les 6 comptes de test.

- **Base neuve : données de référence** (ROADMAP DB-01). La baseline ne contient que le schéma. Une base reconstruite n'avait donc ni catégories système (« Marquer comme payé » échouait : catégorie « Locations » introuvable), ni ligne de page publique (`/presentation` en erreur).
  - Nouvelle migration `20261216000000_reference_data.sql` : les 8 catégories système, avec leurs codes, et la ligne de `public_page`. Sans effet sur la production, puisque les catégories ne sont créées que si la table est vide et que la page publique existe déjà.
  - Le seed local ne crée plus que des catégories ajoutées par la famille.
  - Vérifié en local : paiement enregistré dans « Locations », page publique chargée.
- **Membres : « Créer et autoriser » n'est plus proposé à un validateur.** La base lui refuse l'autorisation (SEC-04, décision D6) : le bouton créait le membre puis affichait une erreur.
- **Membres : une suppression refusée par la base est signalée** au lieu d'afficher « Membre supprimé », comme pour les locations (`deleteMember`).
- **Page publique** : l'éditeur n'est proposé qu'à un membre autorisé, comme l'exigent les policies.
- **Emails : version texte** (SEC-09). Les caractères échappés pour le HTML (`&amp;`, `&#39;`…) sont rétablis dans la phrase d'introduction (`htmlToText`).
- **`inactive-login-reminder`** : prénom échappé dans le HTML (SEC-09), secret comparé en temps constant. La fonction est à redéployer.
- **Récap annuel des finances** : clés React en double (colonnes « Locations » et « Versements » réelles et attendues).
- **Documentation à jour** :
  - `requiredRoles` est dans `navItems.tsx` ;
  - `.github/copilot-instructions.md` : `isRentalInMemberScope`, `getRentalActionPermissions`, `AppShell`, `logger` ;
  - en-tête de `schema.sql`, schéma Mermaid du README (`process-notification-outbox`), `config.toml`, `.gitignore`.
- Tests ajoutés : `deleteMember` refusé, bouton « Créer et autoriser » selon le droit, texte brut des emails.

## [0.3.121] - 2026-12-10

### Modifié

- **Migration « baseline » : les migrations reconstruisent toute la base** (ROADMAP DB-01).
  - `supabase/migrations/20261215000000_baseline.sql` reprend l'état complet de la production au 10/12/2026 (dump identique à `schema.sql`, bucket et policies Storage compris).
    - Les droits par défaut de Supabase sont suspendus pendant la création des objets, pour que les droits obtenus soient exactement ceux de la production.
    - Les réglages de session sont limités à cette migration (`SET LOCAL`).
  - Les 22 migrations précédentes sont déplacées dans `supabase/migrations-archive/` et ne sont plus exécutées.
  - Le Supabase local (DB-02) se construit maintenant en rejouant les migrations au lieu d'une copie de `schema.sql`. Une nouvelle migration s'essaie avec `npm run local:reset` avant la production.
  - Vérifié sur le Supabase local :
    - le dump de la base reconstruite est identique à celui de la production, droits compris ;
    - une migration ajoutée après la baseline s'applique ;
    - l'app se connecte, et `anon` comme un membre sont refusés sur la file des notifications.
  - `config.toml` : le seed absent (`seed.sql`) est désactivé.
  - En-tête de `schema.sql`, README et `CLAUDE.md` : une base se construit par les migrations, jamais en exécutant `schema.sql`.
  - Production : schéma inchangé. Son historique de migrations a été réparé avec `supabase migration repair` : 22 versions marquées « reverted », la baseline marquée « applied ». Aucune migration en attente.

## [0.3.120] - 2026-12-10

### Modifié

- **Supabase local (ROADMAP DB-02) : `npm run local:status` affiche un aide-mémoire.**
  - L'aide-mémoire donne les comptes, le mot de passe et les adresses de l'application, de Studio et des emails, comme après `local:start`.
  - Commande ajoutée dans le README et dans `CLAUDE.md`.

## [0.3.119] - 2026-12-10

### Ajouté

- **Supabase local pour tester sans toucher la production** (ROADMAP DB-02).
  - Pile Supabase dans Docker (OrbStack), configurée dans `dev-local/supabase/config.jsonc` :
    - dossier séparé de `supabase/`, pour que les commandes de production ne le voient jamais ;
    - ports 544xx ;
    - pas d'Edge Functions, donc aucune notification ne peut partir.
  - `scripts/local-supabase.sh` et les commandes `npm run local:start`, `local:reset`, `local:stop` et `local:status` :
    - la base est créée à partir d'une copie de `supabase/schema.sql` (fichier généré, non versionné) et de données fictives (`dev-local/supabase/seeds/10_demo_data.sql`) ;
    - les données comprennent 6 comptes `*@local.test` (admin, validateur, deux propriétaires, Famille & Amis, membre en attente ; mot de passe `motdepasse`), des locations datées à partir d'aujourd'hui (attente, confirmées, chevauchement, refus, terminées dont une payée) et les catégories financières ;
    - le script trouve le socket Docker d'OrbStack s'il est absent du terminal.
  - `npm run dev:local` (`vite --mode localdb`) lance l'application sur cette base, via `.env.localdb` écrit par le script et non versionné. `npm run dev` reste branché sur la production.
  - Vérifié :
    - le schéma de prod se charge sans erreur dans Supabase 17 ;
    - un compte Famille & Amis se connecte et voit les 6 locations, mais aucun mouvement financier ;
    - un visiteur ne voit rien ;
    - l'application en mode `localdb` ne contient plus l'adresse de production.
  - README (section « Supabase local »), `CLAUDE.md` et `.gitignore` mis à jour.

## [0.3.118] - 2026-12-10

### Ajouté

- **Tests des règles d'accès de la base (RLS)** (ROADMAP OPS-01, terminé) : `npm run test:rls` (`scripts/test-rls.sh`).
  - Le script crée un Postgres 17 jetable et y charge une simulation minimale de Supabase (`supabase/tests/rls/00_supabase_stubs.sql` : rôles, `auth.uid()` / `auth.jwt()`, `storage`), puis `supabase/schema.sql`, un jeu de données (admin, validateur, deux propriétaires, deux membres Famille & Amis, un membre en attente, 4 locations) et les scénarios. Aucune connexion à la production.
  - 61 vérifications :
    - **locations** : lecture selon l'autorisation ; création au tarif automatique et en attente pour les profils restreints ; déplacement d'une location confirmée seulement en la remettant en attente (D2) ; paiement réservé aux validateurs, avec création du revenu ; suppression selon D3 ; file des notifications inaccessible aux membres et alimentée avec l'auteur (NOTIF-01) ;
    - **membres** : inscription avec son propre email seulement (SEC-03) ; un membre en attente ne voit que sa fiche ; un validateur ne change ni rôle, ni statut Validateur, ni email, ni compte lié, ni autorisation (SEC-04, D6) ; chaque membre ne change que ses préférences ;
    - **finances** : lecture réservée aux propriétaires et admins ; saisie réservée aux validateurs, à leur nom ; catégories système protégées (FIN-01) ;
    - **fonctions sensibles** fermées aux visiteurs (SEC-09).
  - Workflow `rls-tests.yml` : mêmes tests dans l'image `postgres:17`, à chaque changement sous `supabase/`. Il est séparé de la CI et ne bloque ni la mise en production ni la release.
  - `CLAUDE.md` et README mis à jour.

## [0.3.117] - 2026-12-10

### Ajouté

- **Tests du formulaire de location, de la fiche et du calendrier** (ROADMAP OPS-01), 26 tests en jsdom :
  - `RentalForm.test.tsx` :
    - demande d'un membre Famille & Amis : propriétaire imposé, statut masqué, envoi « en attente » ;
    - tarif automatique recalculé, et tarif saisi à la main conservé ;
    - fin avant le début refusée ; enregistrement désactivé sans propriétaire ;
    - total final envoyé pour une location terminée (DATA-01) ;
    - avertissement de chevauchement (D1) et de remise en attente (D2) ;
    - « Annuler ».
  - `RentalDetail.test.tsx` :
    - changement de statut par un validateur, bloqué pendant l'enregistrement et sans « Terminé » ;
    - statut en lecture seule sans droit de validation ou pour une location terminée ;
    - bouton de paiement selon le statut ;
    - infos post-location (dates réelles, électricité par nuit, total) ;
    - Modifier / Supprimer selon les droits.
  - `CalendarView.test.tsx` :
    - navigation entre les mois, changement d'année et « Aujourd'hui » ;
    - jour cliquable à la souris et au clavier, sauf les jours d'un autre mois ;
    - location affichée chaque jour du séjour ; un clic l'ouvre sans créer de location ;
    - nom du membre et du propriétaire ;
    - affichage ou masquage des jours fériés et des vacances (hook des événements simulé, sans réseau).
  - 288 tests au total.

## [0.3.116] - 2026-12-10

### Ajouté

- **Notifications envoyées par le serveur, étapes 1 et 2 en mode « à blanc »** (ROADMAP NOTIF-01). Rien ne change pour les membres : les notifications partent toujours du navigateur.
  - Migration `20261214000000_notification_outbox.sql` :
    - table `notification_outbox`, avec RLS et sans aucun droit pour `anon` / `authenticated` ;
    - trigger `trg_rentals_enqueue_notification` : un événement par création, changement de statut, clôture, paiement seul ou suppression d'une location, avec la copie de la ligne et l'auteur. Une erreur de la file ne bloque jamais l'enregistrement d'une location ;
    - fonction `claim_notification_outbox`, réservée au service-role : lots sans doublon, reprise après 5 minutes, 5 tentatives au plus.
  - Edge Function `process-notification-outbox` (secret `x-outbox-secret` ou clé service-role) :
    - calcule pour chaque événement les destinataires par canal et par audience, sans rien envoyer ;
    - enregistre le plan dans `notification_outbox.result` et journalise un résumé sans adresse email (`outbox-dry-run`) ;
    - purge les événements traités depuis plus de 30 jours.
  - Workflow `notification-outbox.yml` : appel toutes les heures, ou à la main.
  - Règles de destinataires dans `supabase/functions/_shared/rentalNotificationPlan.ts`, un code sans import utilisé à la fois par la fonction et par Vitest. Le test `rentalNotificationPlan.parity.test.ts` compare ce plan à l'envoi actuel du navigateur (push et email) dans 45 cas : 5 profils de location × création, 4 changements de statut, clôture, suppression et paiement.
  - `tsconfig.json` et Vitest couvrent `supabase/functions/_shared`. README, `CLAUDE.md` et `config.toml` (`verify_jwt = false` déclaré) sont mis à jour.

## [0.3.115] - 2026-12-10

### Supprimé

- **Base de données** (ROADMAP DB-01) : migration `20261213000000_drop_legacy_member_functions.sql`, qui supprime 4 fonctions SQL héritées et inutilisées (`get_current_member_id`, `_role`, `_owner_id`, `_is_editor`). Ni l'app, ni les Edge Functions, ni les policies ne les appellent. Sans `cascade` : la migration échoue sans rien supprimer si un objet en dépend. `supabase/schema.sql` est mis à jour en conséquence.

### Documentation

- **`ROADMAP.md` réorganisée** : tableau « Reste à faire » en tête avec une fiche par sujet ouvert, puis un tableau compact « Fait » (sujet et version) et les décisions prises. Les constats détaillés des sujets terminés sont retirés ; ils restent dans l'historique git du fichier.
- **OPS-02 terminé** : Vercel attend le check `test` de la CI avant de mettre en production (réglage Deployment Checks fait le 10/12). README mis à jour.

## [0.3.114] - 2026-12-10

### Ajouté

- **Tests de composants et de hooks** (ROADMAP OPS-01) : React Testing Library, `@testing-library/user-event` et jsdom en dépendances de développement. Les fichiers `*.test.tsx` (en-tête `// @vitest-environment jsdom`) s'exécutent dans un navigateur simulé ; `src/test/renderWithProviders.tsx` (`TestAppProviders`) fournit les contextes erreurs, toasts et données, et `src/test/setup.ts` démonte les composants après chaque test. Premiers tests : `useRentalModals` (fiche et liste mises à jour localement après paiement, statut, création et suppression ; pas de mutation en double ; liste inchangée et erreur affichée en cas d'échec), `FinancialTabs` (navigation au clavier) et `FinancialTransactionCreateRow` (validation et envoi de la saisie rapide). 210 tests au total.

### Corrigé

- **Développement local** : la notification « nouvelle demande d'accès » aux administrateurs ne part plus depuis un poste local (`isLocalEnv()`, comme les autres notifications).

## [0.3.113] - 2026-12-10

### Modifié

- **Contexte de données partagé** (ROADMAP FE-06) : membre courant (effectif en mode debug), membres et locations passent par `contexts/AppDataContext.tsx` (`useAppDataContext()`) au lieu de descendre de `AppShell` aux pages par props. `AppViewRouter` ne transmet plus que la navigation ; `BasePageProps`, `MembersPageSharedProps`, `RentalsMembersPageSharedProps` et `SuggestionsPageProps` disparaissent ; `useRentalModals()` et `useCreateSubMember()` n'ont plus de paramètres.
- **Plus de rechargement complet après une action sur une location** : création, modification, changement de statut, paiement et suppression remplacent localement la ligne renvoyée par la base (`saveRentalLocally` / `removeRentalLocally`, `utils/rentalCollection.ts`, testé, même tri que `fetchRentals`) au lieu de relire le membre courant, tous les membres et toutes les locations. Les actions sur les membres rechargent toujours tout. Documentation : `CLAUDE.md`, `README.md`.

## [0.3.112] - 2026-12-10

### Modifié

- **`types.ts` séparé** (ROADMAP FE-06, partiel) : les 49 types de props des composants et des pages passent dans `src/componentProps.ts` ; `types.ts` (761 → 372 lignes) ne garde que les types métier et n'importe plus rien (fin de l'import inversé depuis `services/changelogParser`). Imports mis à jour dans 45 fichiers. Documentation : `CLAUDE.md`, `.github/copilot-instructions.md`.
- **Nouveautés** (ROADMAP OPS-05) : 19 anciennes entrées de `WHATS_NEW.md` sans changement notable pour les membres (sécurité en coulisses, performance, ménage du code, outillage : 0.3.34, 0.3.37, 0.3.60, 0.3.62, 0.3.76 à 0.3.79, 0.3.84 à 0.3.87, 0.3.91, 0.3.92, 0.3.102 à 0.3.104, 0.3.106, 0.3.107) passent en versions techniques et disparaissent de l'historique des nouveautés.

## [0.3.111] - 2026-12-10

### Modifié

- **`FinancialTransactionList.tsx` découpé** (ROADMAP FE-06, partiel) : 535 → 83 lignes. Les informations affichées (dates, libellés, totaux, notes, droits de modification) sont préparées une seule fois par `buildTransactionListItems` (`utils/financialTransactionList.ts`, testé) pour le tableau et les cartes mobiles, au lieu d'être recalculées dans chaque vue. Nouveaux composants `FinancialTransactionCreateRow` (saisie rapide), `RentalPaymentTableRow` / `TransactionTableRow` et `RentalPaymentCard` / `TransactionCard` ; types `RentalPaymentGroupView` et `FinancialTransactionView`.

### Corrigé

- **Historique des mouvements retirés** : la colonne « Actions » avait une cellule manquante sur les mouvements saisis à la main ; elle affiche maintenant « — ».

## [0.3.110] - 2026-12-10

### Ajouté

- **Versions techniques sans notification** (ROADMAP OPS-05) : une version dont l'entrée `WHATS_NEW.md` n'a pas de puce (`_Version technique : rien ne change pour vous._`, constante `TECHNICAL_RELEASE_NOTE`) n'ouvre plus la fenêtre « Nouveautés » et n'apparaît pas dans l'historique. `ci.yml` compare désormais la version d'avant le push (`github.event.before`, `HEAD^` en secours) et n'appelle `notify-deploy` que si une des versions poussées a des nouveautés (`scripts/should-notify-deploy.ts`, exécuté par Node 22 ; logique testée dans `src/services/releaseNotes.ts`). Les versions 0.3.108 et 0.3.109 passent en versions techniques. Documentation : `CLAUDE.md`, `.github/copilot-instructions.md`.

## [0.3.109] - 2026-12-10

### Modifié

- **`FinancialsPage.tsx` découpé** (ROADMAP FE-06, partiel) : 738 → 286 lignes. Les actions (mouvements, catégories, échéanciers) et l'état des fenêtres passent dans le hook `useFinancialMutations` ; l'onglet « Mouvements » dans `FinancialMovementsTab` avec `FinancialTransactionFilters` ; les onglets accessibles au clavier dans `FinancialTabs`. Calculs de période en fonctions pures testées dans `utils/financialPeriod.ts` (`isTransactionInPeriod`, `matchesTransactionFilters`, `getPeriodLabel`, `shiftPeriod`, `getAvailableYears`) et `getParisTodayString` dans `utils/parisDate.ts`. Nouveaux types `FinancialTransactionFilters` et `ContributionReceiptDraft`. Aucun changement de comportement.

## [0.3.108] - 2026-12-10

### Modifié

- **`App.tsx` découpé** (ROADMAP FE-06, partiel) : 492 → 94 lignes. La logique passe dans des hooks : `useAuthSession` (session, mot de passe oublié, dernière connexion via `apiCrud.recordMemberLogin`), `useAppData` (membre courant, membres, locations), `useAppNavigation` (vue et filtres des locations), `useDebugImpersonation`. Nouveaux fichiers `components/app/AppShell.tsx`, `components/app/navItems.tsx` (`canAccessView`, `getAvailableNavItems`), `components/Auth/PasswordRecovery.tsx`, `services/authService.ts` et `utils/deepLink.ts` (`parseDeepLink`, testé ; un statut inconnu dans l'URL est désormais ignoré). Aucun changement de comportement.

## [0.3.107] - 2026-12-10

### Modifié

- **Catégories système identifiées par un code fixe** (ROADMAP FIN-01) : « Locations » et « Versements des propriétaires » portent désormais un `code` (`rentals`, `owner_contributions`) au lieu d'être retrouvées par leur nom. Le trigger de paiement des locations, les policies des catégories et des mouvements, et la page Finances (`findFinancialCategoryByCode`, `isProtectedFinancialCategory`, testés) s'appuient sur ce code. Le code ne peut plus être modifié (trigger `trg_financial_categories_guard_identity`). Migration `20261212000000_financial_category_codes.sql` : **à appliquer avec `npm run supabase:push` avant de pousser ce commit**.

## [0.3.106] - 2026-12-10

### Modifié

- **Conversions base ↔ application regroupées dans `apiMappers.ts`** (ROADMAP FE-08) : la connexion (`App.tsx`, `useAuthorization`), les notifications (`rentalActorsService`, `suggestionNotifications`), l'abonnement push et plusieurs écritures d'`apiCrud` (catégories, annulation d'un mouvement, page publique et ses images) n'écrivent plus de noms de colonnes à la main. Nouveaux mappers testés : `mapMemberAuthLinkToDb`, `mapMemberAccessFromDb`, `mapPendingMemberToDb`, `mapMemberContactFromDb`, `mapFinancialCategoryToDb`, `mapPushSubscriptionToDb`, `mapPublicPageToDb`, `mapPublicPageImageToDb` ; colonnes partagées `MEMBER_ACCESS_COLUMNS` et `MEMBER_CONTACT_COLUMNS` dans `dbTypes.ts`. Aucun changement de comportement ni de migration.

## [0.3.105] - 2026-12-10

### Corrigé

- **Échéanciers de versements déjà utilisés protégés** (ROADMAP FIN-03) : dès qu'un versement non annulé est reçu, le propriétaire, le montant, la fréquence, le jour et la date de début sont grisés dans « Modifier les versements récurrents », avec une explication ; la date de fin reste modifiable sans pouvoir précéder la dernière échéance payée (`getLatestReceivedDueDates`, testé). Même règle en base : migration `20261211020000_lock_schedules_with_received_contributions.sql` (trigger `trg_owner_contribution_schedules_guard_history`). Arrêt et réactivation restent possibles. **À appliquer** avec `npm run supabase:push`.

## [0.3.104] - 2026-12-10

### Corrigé

- **Coût d'électricité limité au centime** (ROADMAP FIN-06) : migration `20261211010000_electricity_cost_two_decimals.sql`. Les valeurs existantes sont arrondies à 2 décimales et la contrainte `rentals_electricity_cost_check` impose un montant positif avec au plus 2 décimales (le type `numeric` n'est pas changé : des policies de `rentals` utilisent la colonne). `mapRentalToDb` arrondit au centime avant l'envoi (testé). **À appliquer** avec `npm run supabase:push` avant de pousser l'app.
- **Plus de liste tronquée à 1000 lignes** (ROADMAP FIN-06) : locations, transactions financières, messages et votes des Suggestions sont lus par pages de 1000 (`fetchAllPages` dans `services/pagination.ts`, testé), avec un ordre stable terminé par `id`.

## [0.3.103] - 2026-12-10

### Sécurité

- **Abonnements push des membres désactivés supprimés** (ROADMAP SEC-06) : migration `20261211000000_purge_push_subscriptions_of_revoked_members.sql`. Le trigger `trg_members_purge_push_subscriptions` (fonction `SECURITY DEFINER`, exécution retirée à `public`, `anon` et `authenticated`) supprime les abonnements d'un membre quand il est désactivé, supprimé ou rattaché à un autre compte. Nettoyage unique des abonnements des membres déjà désactivés (seulement ceux liés par `auth_user_id`). **À appliquer** avec `npm run supabase:push`.

## [0.3.102] - 2026-12-10

### Sécurité

- **Politique de sécurité du contenu (CSP), en observation** (ROADMAP SEC-02) : `vercel.json` envoie `Content-Security-Policy-Report-Only`. Sont autorisés le site lui-même, le projet Supabase (`https://` et `wss://`), les polices Google, `data.education.gouv.fr`, les photos de profil Google (`*.googleusercontent.com`) et les scripts et mesures Vercel ; `object-src`, `frame-src` et `frame-ancestors` sont à `'none'`. Rien n'est bloqué pour l'instant : les violations sont envoyées à la nouvelle Edge Function `csp-report`, qui les journalise (directive, adresse bloquée et page, sans paramètres d'URL) sans rien écrire en base. Testé en local en mode bloquant sur la page de connexion et sur `/presentation` : aucune violation ; le banc de test signale bien une police bloquée quand on retire `fonts.gstatic.com`.
- **En-têtes de sécurité** : `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` et `Permissions-Policy` (caméra, micro et géolocalisation désactivés).
- **Déploiement** : `npm run supabase:deploy -- csp-report` (déclarée avec `verify_jwt = false` dans `supabase/config.toml`, le navigateur envoie le rapport sans jeton).

### Documentation

- README (fonctions et en-têtes), `CLAUDE.md` et `copilot-instructions.md` : toute nouvelle source externe doit être ajoutée à la CSP.

## [0.3.101] - 2026-12-10

### Modifié

- **Page Suggestions repensée** (ROADMAP UX-04, demandes du 10/12) :
  - **Bouton « Proposer une idée »** en haut de la page (pleine largeur sur mobile), à la place du petit lien « Commencer un nouveau sujet » placé sous la liste. Il ouvre en haut de la page le formulaire « Nouvelle idée » (`SuggestionNewTopicForm`, remplace `SuggestionMessageForm`) en deux étapes : choisir la catégorie (boutons, `aria-pressed`, description affichée), puis écrire l'idée. « Publier » reste grisé tant qu'aucune catégorie n'est choisie, avec une phrase qui l'explique. La catégorie du filtre en cours est présélectionnée ; on peut donc publier depuis la vue « Toutes ». Après publication, si le filtre en cours ne montre pas la catégorie choisie, la page affiche cette catégorie.
  - **Toutes les catégories par défaut** : la page s'ouvrait sur « local » ; un lien de notification (`?view=suggestions`) montre donc le nouveau message quelle que soit sa catégorie.
  - **Barre de filtre** (`SuggestionCategoryFilter`) : un encadré « Afficher : » avec une pastille « Toutes » et une par catégorie, chacune avec son nombre de messages (`aria-pressed`) ; sur mobile, une liste déroulante « Afficher » (libellés trop longs pour des pastilles). Le bouton séparé « Voir toutes les suggestions » et l'intertitre « Sujets en cours » disparaissent.
  - **Liste vide** : « Aucune idée ici pour l'instant. » avec un bouton « Proposer la première idée ».
  - **Débordement des cartes sur mobile** (retour du 10/12) : dans la vue « Toutes », le badge de catégorie s'ajoute à l'auteur et à la date sur une ligne qui ne pouvait pas passer à la ligne ; le texte se tassait en colonnes et les boutons modifier et supprimer d'une réponse sortaient de la carte (7 px, mesuré dans Chrome sur 340 px). La ligne passe désormais à la ligne (`flex-wrap`, `min-w-0`) et le « · » est masqué sur mobile. Aucun débordement mesuré sur la page à 340 px.
  - Rendu vérifié dans Chrome à 500 et 1100 px de large.

## [0.3.100] - 2026-12-10

### Corrigé

- **Cœur de vote centré verticalement** (retour du 10/12) : dans une carte des Suggestions, la colonne des votes s'étirait sur toute la hauteur de la carte et centrait le cœur. Elle est maintenant calée en haut (`self-start`, `SuggestionMessageCard`), au niveau du nom de l'auteur.

## [0.3.99] - 2026-12-10

### Ajouté

- **Aperçu avant publication** (ROADMAP UX-03, demande du 10/12) : la zone de saisie mise en forme (`RichTextArea`) a un sélecteur « Écrire / Aperçu » (`ViewModeToggle`). L'aperçu affiche le texte avec le même rendu que le message publié (`MarkdownContent`, classe passée par `previewClassName`) : titres, gras, italique, listes et liens. Il sert pour un nouveau message, une réponse et la modification d'un message dans les Suggestions, et aussi dans l'éditeur de la page publique (texte d'aide mis à jour). La zone de texte reste montée pendant l'aperçu (curseur et annulation conservés). Un texte vide, par exemple après une publication, revient automatiquement en mode « Écrire ». Rendu vérifié dans Chrome à 500 et 1100 px de large.
- **Titres `#`, `##` et `###`** (demande du 10/12) : seul `## ` était reconnu. Le découpage du texte passe dans `utils/markdownBlocks.ts` (`parseMarkdownBlocks`, `parseHeadingLine`, `setHeadingLevel`, testés) : `#` donne un grand titre (`h2`), `##` un titre moyen (`h3`), `###` et au-delà un petit titre (`h4`), avec jusqu'à 3 espaces avant et au moins un espace après les dièses (`#hashtag` reste du texte). Les aides de l'éditeur de la page publique citent les trois niveaux.
- **Liste « Titre » dans la barre d'outils, Suggestions comprises** : le bouton « Titre » était masqué dans les Suggestions (option `compact` de `RichTextArea`, supprimée). Il devient une liste « Grand titre (#) », « Titre moyen (##) », « Petit titre (###) » et « Texte normal », appliquée à la ligne du curseur (l'ancien niveau est remplacé). La phrase d'aide de la barre ne s'affiche plus qu'à partir de 1024 px et « • Liste » ne se coupe plus, pour que la barre tienne sur une ligne sur ordinateur ; sur un téléphone étroit, « Écrire / Aperçu » passe à la ligne. Vérifié dans Chrome.

### Corrigé

- **Caractères de mise en forme dans les notifications des Suggestions** : l'extrait du push et de l'email (`buildMessageExcerpt`) montrait `##`, `**` ou `- `. Il passe désormais par `markdownToPlainText` (`utils/markdownBlocks.ts`, testé).

## [0.3.98] - 2026-12-10

### Ajouté

- **Notifications des Suggestions** (ROADMAP NOTIF-03, demande du 10/12) : quand un message ou une réponse est publié dans la page Suggestions, tous les membres autorisés sauf l'auteur reçoivent un push (« Nouvelle suggestion 💡 » ou « Nouvelle réponse à une suggestion 💬 », avec l'auteur et un extrait) et un email (`suggestionPostedTemplate`, catégorie, extrait, bouton « Voir les suggestions »). Nouveau service `suggestionNotifications.ts`, appelé sans bloquer par `createSuggestionMessage` ; envois par paquets de 50 destinataires ; ignoré en local comme les autres notifications. Le lien `?view=suggestions` ouvre la page (`App.tsx`). Fonctions `chunkRecipients`, `buildMessageExcerpt` et `getSuggestionRecipients` (`notificationUtils.ts`) et modèle d'email testés.
- **Nouveau type de notification `suggestion_posted`** : `types.ts`, fonction `send-push` et migration `20261210240000_user_notifications_suggestion_type.sql` (contrainte de `user_notifications`). **À appliquer** avec `npm run supabase:push`, puis **déployer** avec `npm run supabase:deploy -- send-push`, avant de pousser l'app.

## [0.3.97] - 2026-12-10

### Corrigé

- **Email absent quand une demande repasse en attente** (ROADMAP NOTIF-02) : `notifyEmailStatusChange` ne prévenait les autres propriétaires et les validateurs que pour une confirmation ou un refus, alors que le push partait aussi pour « en attente ». Une location confirmée dont les dates changent repasse en attente (DATA-10) : les validateurs reçoivent désormais aussi l'email, pour la revalider (décision D4 : tous les canaux). Test du modèle ajouté.
- **Nom de repli « membre » dans les notifications** : `getRentalActors` retente une fois la lecture des membres en cas d'erreur ; si elle échoue encore ou si le propriétaire n'existe plus, le texte devient « membre inconnu » (`UNKNOWN_MEMBER_NAME` dans `messageCatalog.ts`).

## [0.3.96] - 2026-12-10

### Ajouté

- **Affichage en tableau des locations** (ROADMAP UX-02, demande du 10/12) : bouton « Cartes / Tableau » sur la page Locations (`ViewModeToggle`, `aria-pressed`), choix mémorisé dans le navigateur (`useRentalsViewMode`, clé `rentals_view_mode`). Le tableau (`RentalTableRow`) reprend les informations et actions de la carte : avatar, locataire et propriétaire, dates prévues et réelles, nuits, personnes, statut, montant dû avec le détail (tarif de location, électricité et coût par jour), paiement (bouton pour les validateurs), notes, modifier et supprimer. Une ligne ouvre la fiche au clic, à Entrée ou à Espace. Le tableau défile horizontalement sur petit écran ; son conteneur est en `relative` pour que le texte caché de l'en-tête « Actions » (`sr-only`, en position absolue) ne déborde pas : sinon la page s'élargissait sur mobile (961 px pour un écran de 500 px, mesuré dans Chrome) et les fenêtres s'ouvraient hors de l'écran. Sur mobile, le sélecteur prend toute la largeur (boutons côte à côte) ; sur ordinateur, il garde sa taille.
- **Locations triées et filtrées par année** : la page Locations affiche les plus récentes en premier (`sortRentalsMostRecentFirst`, l'ordre de l'API reste croissant pour le calendrier) et un filtre « Année » (`getRentalYear`, année du début à l'heure de Paris ; `getRentalYearOptions`) vaut l'année en cours par défaut. Un lien qui arrive avec un filtre de statut ou de paiement (emails, tableau de bord) affiche toutes les années, pour ne pas cacher une demande de l'année suivante. Le compteur indique « 12 locations sur 40 » quand des filtres s'appliquent. Fonctions testées.

### Documentation

- `supabase/schema.sql` régénéré depuis la production après la migration `20261210220000` (nuits calendaires).

## [0.3.95] - 2026-12-10

### Corrigé

- **Écarts de dates affichés à la minute** (retour de test) : une location prévue du 01/01 au 04/01 et terminée à 12 h 01 au lieu de 12 h apparaissait comme modifiée (dates barrées, « D+1min »). La location se payant à la nuit, les dates réelles sont désormais comparées **au jour**, à l'heure de Paris : nouvelles fonctions `getParisDayOffset`, `getActualDayOffsets` et `hasActualDatesChanged` (`rentalUtils.ts`), utilisées par la carte, la fiche, le formulaire (section après séjour) et le message de fin de séjour. Les écarts s'affichent en jours (« A+1j · D-2j », « arrivée +1 jour »).
- **Nombre de nuits** : `getDurationDays` compte les jours calendaires à Paris entre l'arrivée et le départ au lieu d'arrondir les heures (vendredi 8 h → dimanche 22 h = 2 nuits, et non 3). `getDaysForRental` (statistiques) suit la même règle.
- **Tarif automatique en base** : migration `20261210220000_auto_rental_price_counts_nights.sql`, même calcul dans `auto_rental_price` (test de parité mis à jour). **À appliquer** avec `npm run supabase:push` au moment du push. Les tarifs déjà enregistrés ne changent pas.

## [0.3.94] - 2026-12-10

### Modifié

- **Rôles réservés à l'admin** (décision D6, ROADMAP SEC-04) : un validateur ne peut plus choisir le rôle d'un membre ni donner ou retirer le statut « Validateur ». Nouvelle permission `changeMemberRoles` (admin uniquement, testée) ; dans `MemberForm`, le rôle et la case « Validateur » sont verrouillés avec une explication, et un nouveau membre créé par un validateur est « Famille & Amis ».
- **Base** : migration `20261210200000_validators_cannot_change_roles.sql` (garde `owner_editor_member_update_is_safe` avec `is_editor`, policies `members_owner_editor_update_non_admin` et `members_owner_editor_insert_non_admin`). **À appliquer** avec `npm run supabase:push`.

### Documentation

- ROADMAP : décision D4 (tous les canaux de notification, auteur compris) et D6 enregistrées.

## [0.3.93] - 2026-12-10

### Ajouté

- **Bandeau « Nouvelle version disponible »** (ROADMAP PWA-01) : le build publie `/version.json` (identifiant du commit, plugin dans `vite.config.ts`, constante `__APP_BUILD_ID__`). Quand l'app revient au premier plan (ou toutes les 30 min), `useAppUpdate` compare ce fichier au build en cours et `AppUpdateBanner` propose « Mettre à jour » (rechargement). Production uniquement. Comparaison testée (`appUpdate.test.ts`).

### Modifié

- **Service worker** (`public/sw.js`) : suppression du gestionnaire `fetch` qui relayait chaque requête sans rien mettre en cache (latence inutile ; Chrome ne l'exige plus pour installer l'app). Au clic sur une notification, repli sur une nouvelle fenêtre si l'onglet existant ne peut pas être redirigé.
- **Manifest** : icônes `any` et `maskable` séparées, avec de nouvelles icônes `icon-maskable-192.png` / `icon-maskable-512.png` (fond blanc et marge pour que le masque ne rogne pas le drapeau) ; ajout de `lang`, `dir` et `scope`.

## [0.3.92] - 2026-12-10

### Ajouté

- **Script `npm run supabase:deploy`** : vérifie que le dossier est lié au bon projet Supabase, puis lance `supabase functions deploy`. Usage : `npm run supabase:deploy -- calendar-ics` (sans nom, toutes les fonctions sont redéployées). README, `CLAUDE.md` et `.github/copilot-instructions.md` mis à jour.

### Documentation

- `supabase/schema.sql` régénéré depuis la production après la migration `20261210180000` (ROADMAP SEC-09 terminé : migration appliquée, `calendar-ics` déployée et testée en ligne).

## [0.3.91] - 2026-12-10

### Sécurité

- **Durcissements secondaires** (ROADMAP SEC-09) :
  - Base : nouvelle migration `20261210180000_harden_guard_functions_and_image_bucket.sql` (fonctions de garde des policies réservées aux membres concernés et retirées aux visiteurs non connectés ; bucket des photos de la page publique limité à 5 Mo et aux images). **À appliquer** avec `npm run supabase:push`.
  - Fonction `calendar-ics` : valeurs nettoyées (sauts de ligne, caractères de contrôle, longueur), emails et lien validés, dates invalides refusées (400). **À déployer** avec `supabase functions deploy calendar-ics`.
  - App : le fichier `.ics` généré dans le navigateur suit les mêmes règles (`escapeIcsText`, `escapeIcsParam`, `isValidIcsEmail` dans `calendarEvent.ts`, testés) ; l'extension d'une photo envoyée est déduite de son type d'image et non de son nom.

### Documentation

- ROADMAP : D7/FIN-04 tranché (versements libres, aucun changement) ; étapes Vercel pour attendre la CI avant la mise en production.

## [0.3.90] - 2026-12-10

### Modifié

- **Une erreur = une seule fenêtre** (ROADMAP FE-03) : les échecs d'action s'affichaient jusqu'à trois fois (toast, modale globale, encadré dans la page). Règle unique : `setError` ouvre `ErrorModal`, sans toast d'erreur ni `ErrorDisplay` en plus (`useRentalModals`, `MembersPage`, `SuggestionsPage`, `CalendarPage`, `RentalsPage`, `FinancialsPage`, `UserInfoCard`, `useCreateSubMember`). L'erreur de chargement de Finances reste affichée dans la page avec « Réessayer » (`useFinancials` n'appelle plus le contexte global). Règle documentée dans `.github/copilot-instructions.md`.
- **Fenêtre d'erreur simplifiée** (`ErrorModal`) : titre « Oups, ça n'a pas marché », consigne en une phrase, grand bouton rouge « Envoyer l'erreur » (`ErrorShareButton` : partage natif, sinon copie dans le presse-papiers), détails techniques repliés. La fenêtre passe au-dessus des formulaires (pile des modales, `role="alertdialog"`), Escape ne ferme qu'elle et le focus revient à l'élément d'origine.

### Corrigé

- **Erreur du bouton « Emails activés » jamais affichée** : le composant lisait l'état `error` d'avant l'appel. `toggle()` (`useEmailNotifications`) renvoie désormais le message d'erreur, affiché dans la fenêtre d'erreur.

## [0.3.89] - 2026-12-10

### Corrigé

- **Vacances scolaires affichées à partir du vendredi** : l'API donne des minuits à l'heure de Paris exprimés en UTC (`2025-10-17T22:00Z` = samedi 18/10) ; couper la chaîne affichait la veille. Nouvelle fonction `toVacationDates` (`schoolHolidaysService.ts`) : du premier jour à Paris jusqu'à la veille de la reprise (`end_date` est le jour de la reprise). Clé du cache local passée en `v2` pour écarter les anciennes dates. Vérifié sur le calendrier 2025-2026 ; tests ajoutés.

## [0.3.88] - 2026-12-10

### Corrigé

- **Finances : nom du propriétaire affiché à la place du membre qui loue** : « Locations à venir » (`ProjectedRentalList`) et le détail des paiements de location (`FinancialTransactionList`) n'affichaient que le propriétaire, même quand la location était faite par un membre « Famille & Amis ». Ils affichent désormais le membre qui loue, puis son propriétaire. Nouvelles fonctions `getMemberDisplayName` et `getRentalTenantNames` (`rentalUtils.ts`), testées.

## [0.3.87] - 2026-12-10

### Sécurité

- **Échappement HTML des emails** (ROADMAP SEC-09, partiel) : nouvelle fonction `escapeHtml` (`emailTemplates.ts`). Le titre, `h1`, `infoBox`, les boutons (libellé et lien) et les noms ou dates insérés dans les paragraphes HTML sont échappés ; la version texte brut de l'email reste inchangée. Tests ajoutés.

## [0.3.86] - 2026-12-10

### Performance

- **Calculs mémoïsés** (ROADMAP PERF-01) : `useMemo` sur la grille et l'index des locations du calendrier (`CalendarView`), les statistiques du tableau de bord (`DashboardStats`) et les liens « Ajouter au calendrier » de chaque carte (`RentalCard`, dont le contenu `.ics` encodé), recalculés seulement quand leurs données changent.

### Documentation

- ROADMAP : tableau de suivi de l'audit d'août mis à jour (7 points corrigés depuis).

## [0.3.85] - 2026-12-10

### Modifié

- **Hooks git versionnés** (ROADMAP OPS-03, partiel) : `pre-commit` et `post-commit` sont copiés à l'identique dans `.githooks/` ; nouveau script `npm run hooks:install` (`git config core.hooksPath .githooks`). Le comportement ne change pas (`npm run fix` puis `git add -A`) : le limiter aux fichiers indexés reste à décider.

### Corrigé

- `release.yml` (0.3.84) : `set -eu` au lieu de `set -euo pipefail`, car `git log | head -n 1` peut recevoir SIGPIPE et faire échouer la création des releases.

### Documentation

- `README.md` et `CLAUDE.md` : hooks versionnés et commande d'installation.

## [0.3.84] - 2026-12-10

### Modifié

- **CI et release** (ROADMAP OPS-02) :
  - `ci.yml` passe à Node 22 (Node 20 est en fin de vie) et installe avec `npm ci`, sans `--legacy-peer-deps` (installation vérifiée sans conflit) ;
  - `release.yml` se déclenche après une CI verte sur `main` (`workflow_run`), et non plus à chaque push, CI en échec comprise ;
  - un push qui contient plusieurs versions crée une release pour chacune (de la dernière release existante à la version courante, 30 au plus), chaque tag pointant sur le commit qui a ajouté la version au CHANGELOG ; avant, seule la dernière version était publiée.

### Documentation

- `README.md` et `CLAUDE.md` : Node 22 et nouveau fonctionnement des releases.

## [0.3.83] - 2026-12-10

### Ajouté

- **Bouton de création sur mobile** (ROADMAP UX-01) : nouveau composant `FloatingActionButton` (`components/ui/`), affiché dans le calendrier sous la largeur `sm`, au-dessus de la barre de navigation du bas. Le bouton « Nouvelle location » du calendrier y était masqué : sur téléphone, il fallait toucher un jour du calendrier pour créer une demande.

## [0.3.82] - 2026-12-10

### Accessibilité

- **Modales** (ROADMAP A11Y-01) : id de titre unique (`useId`), pile des modales ouvertes (`modalStack.ts`, testé) : Escape ne ferme que la modale du dessus, le défilement reste bloqué tant qu'une modale est ouverte ; focus placé dans la modale à l'ouverture, gardé à l'intérieur avec Tab / Maj+Tab, rendu à l'élément d'origine à la fermeture.
- **`Combobox`** (choix d'un membre) : utilisable au clavier (flèches, Entrée, Échap, Tab), rôles `combobox` / `listbox` / `option`, `aria-activedescendant`, libellé relié au champ ; Échap ferme la liste sans fermer la modale ; le bouton « Effacer » fonctionne au clavier.
- **Éléments cliquables** : `Card` cliquable (cartes de location) et `CalendarCell` (jours du calendrier) deviennent focusables et s'activent avec Entrée / Espace ; nouvelle fonction `clickOnEnterOrSpace` (`src/utils/keyboardActivation.ts`, testée), qui ignore les touches pressées sur un bouton enfant (aussi appliquée à la vue mobile du calendrier).
- **ARIA** : `aria-current="page"` sur la navigation, `aria-pressed` sur les catégories des Suggestions.
- **Toasts** : la zone `aria-live` reste montée même vide ; les toasts d'erreur sont en `role="alert"`.

## [0.3.81] - 2026-12-10

### Corrigé

- **Montant d'une location calculé différemment selon l'écran** (ROADMAP FIN-01, partiel) : nouvelle fonction `getRentalAmountDue` (`rentalUtils.ts`), alignée sur le trigger SQL (total final, sinon tarif + électricité, arrondi au centime). Elle remplace `totalPrice ?? price` dans le tableau de bord (total impayé, désormais additionné en centimes), les notifications push et email, le récapitulatif texte et les locations à venir des Finances. Auparavant, une location terminée sans total final y oubliait l'électricité.
- **Tarif automatique** : `getAutoRentalPrice` compte au moins une personne, comme la fonction SQL `auto_rental_price` utilisée par la RLS ; un test de parité compare les deux formules (heure d'été, heure d'hiver, moins d'une nuit, 0 personne).

## [0.3.80] - 2026-12-10

### Corrigé

- **Le récapitulatif annuel ne s'additionnait pas au solde** (ROADMAP FIN-02) : la colonne réelle « Versements » rattachait chaque versement au mois de son échéance, alors que le solde utilise la date de la transaction. Un versement payé en retard ou lié à une échéance disparue manquait dans la colonne, mais restait dans le solde.
  - nouveau champ `contributionIncomeCents` (`FinancialMonthSummary`), calculé sur la date de la transaction, utilisé par la colonne « Versements » de `FinancialYearBreakdown` : Locations + Versements + Autres revenus − Dépenses = Solde ;
  - `receivedContributionCents` reste rattaché à l'échéance, pour le suivi « attendus / reçus » ;
  - test ajouté.

## [0.3.79] - 2026-12-10

### Performance

- **Vacances scolaires chargées en une requête et mises en cache** (ROADMAP PERF-01) : `schoolHolidaysService` parcourait 600 lignes (une par académie) en 6 requêtes successives à chaque ouverture de l'app.
  - une seule requête `group_by` (environ 75 lignes, dédoublonnées par l'API) ;
  - cache `localStorage` de 7 jours (`school_vacations_zone_a_v1`), en plus du cache mémoire ;
  - promesse partagée entre appels simultanés ;
  - tests ajoutés (fetch et stockage simulés).

## [0.3.78] - 2026-12-10

### Performance

- **Toasts sans re-rendu global** (ROADMAP PERF-01) : `ToastContext` sépare les actions (`showToast`, `removeToast`, `clearToasts`, valeur mémoïsée) et la liste des toasts (nouveau contexte lu par `useToastList`, réservé à `ToastViewport`). Afficher ou retirer un toast ne relance plus le rendu de toutes les pages qui appellent `useToast`.
- **Page publique chargée à la demande** (ROADMAP PERF-01) : `PublicPage` (`/presentation`) est importée avec `lazy` et `importWithReload` ; le bundle principal perd environ 15 Ko.
- `package.json` est lu par import nommé (`import { version }`) dans `App.tsx` et `useWhatsNew.ts`.

## [0.3.77] - 2026-12-10

### Modifié

- **Conventions du projet** (ROADMAP FE-08, partiel) :
  - plus aucun texte de toast écrit en dur : les refus d'action, le paiement (`useRentalModals`), la réactivation d'un échéancier (`FinancialsPage`), le membre sans email (`MembersPage`) et l'erreur des notifications email passent par `messageCatalog.ts` (`TOAST_MESSAGES.rental.denied`, `paymentConfirmed`, `paymentCancelled`, `paymentError`, `financial.scheduleReactivated`, `member.passwordResetNoEmail`) ;
  - libellés et couleurs de statut de `RentalDetail` et `RentalForm` lus depuis `rentalStatus.ts` au lieu d'être écrits en dur ;
  - `deletePublicPageImage` utilise `logger.error` au lieu de `console.error`.

## [0.3.76] - 2026-12-10

### Supprimé

- **Code mort** (ROADMAP FE-07) :
  - `src/hooks/usePermissions.ts` (fichier inutilisé) ;
  - `parseChangelogForVersion` et l'import `CHANGELOG.md?raw` de `changelogParser.ts` ; `parseWhatsNewForVersion` ;
  - `hasPermission` (`permissions.ts`), `getMemberRoleLabel` et `MEMBER_ROLE_BG_COLOR_MAP` (`memberStatus.ts`), `getCurrentPushSubscriptionRecord` (`pushNotifications.ts`), le type `NotificationPayload` ;
  - `CACHE_NAME` dans `public/sw.js` ;
  - l'appel à `useRentalModals` dans `DashboardPage`, qui ne servait qu'à afficher l'erreur globale en double (la modale d'erreur l'affiche déjà) ;
  - `handleSignOut`, défini deux fois dans `App.tsx`, n'existe plus qu'une fois, au niveau du module.

## [0.3.75] - 2026-12-10

### Corrigé

- **Texte perdu quand la publication d'une suggestion échoue** (ROADMAP FE-05) : les handlers de `SuggestionsPage` interceptaient l'erreur, si bien que le formulaire croyait à un succès et vidait la saisie. `handleCreate`, `handleReply` et `handleSaveEdit` résolvent désormais `true` ou `false`, et `SuggestionMessageForm`, la réponse (`SuggestionMessageList`) et l'édition (`SuggestionMessageCard`) ne vident ou ne ferment la saisie qu'en cas de succès.

## [0.3.74] - 2026-12-10

### Corrigé

- **La page Finances se vidait à chaque action** (ROADMAP FE-01) : `useFinancials` affichait l'écran de chargement à chaque rechargement, ce qui démontait la page (onglet, saisie, historique ouvert perdus). L'écran n'apparaît plus qu'au premier chargement ; `currentMember` est lu via une ref, pour que le rafraîchissement du jeton ne relance plus le chargement.
- **Le filtre « propriétaire » des locations se réinitialisait après chaque action** (ROADMAP FE-02) : l'effet de `RentalsPage` dépendait de l'objet `currentMember`, recréé à chaque rechargement ; il dépend maintenant de la valeur par défaut calculée (une chaîne).
- **Écran d'erreur après un déploiement** (ROADMAP FE-04) : nouvelle fonction `importWithReload` (`src/utils/importWithReload.ts`), utilisée pour le chargement différé de `FinancialsPage`. Si l'ancien fichier JS n'existe plus, la page se recharge une fois ; un second échec dans les 10 secondes remonte normalement (pas de boucle). Tests ajoutés.

## [0.3.73] - 2026-12-10

### Corrigé

- **Mouvements sans date invisibles dans les Finances** (ROADMAP FIN-05) : les paiements de location importés sans `transaction_date` n'entraient dans aucune période, aucune liste ni aucun solde, sans le moindre signalement. Nouveau composant `UndatedTransactionsNotice`, affiché dans l'onglet Résumé de `FinancialsPage` : nombre, total et liste de ces mouvements. Il ne s'affiche pas s'il n'y en a aucun. Le trigger de paiement date toujours les nouveaux revenus : seuls d'anciens imports sont concernés.

## [0.3.72] - 2026-12-10

### Corrigé

- **Jour calculé en UTC au lieu de l'heure de Paris** (ROADMAP FIN-06, partiel) :
  - `isInPeriod` (`financialCalculations.ts`) ne tronque plus l'horodatage avec `slice(0, 10)` avant la conversion à Paris : un séjour qui commence le 1er entre minuit et 2 h tombait dans le mois précédent (Finances, locations à venir) ;
  - nouvelle fonction `toParisDateString` (`src/utils/parisDate.ts`), utilisée pour la date « Retiré le » des mouvements annulés et pour le nom du fichier `.ics` ;
  - tests ajoutés (heure d'été, heure d'hiver, passage d'année).
- **Total d'une location calculé en flottants** (ROADMAP FIN-06) : nouvelle fonction `computeRentalTotal` (`rentalUtils.ts`), arrondie au centime, utilisée partout dans `RentalForm` (par exemple 70,10 + 12,20 donnait 82,30000000000001).

### Documentation

- ROADMAP : FIN-04 mis en attente d'une décision (D7), car le corriger déplacerait les dates d'échéance d'échéanciers existants et détacherait les versements déjà reçus.

## [0.3.71] - 2026-12-10

### Corrigé

- **Notifications de paiement envoyées depuis un poste de développement** (ROADMAP DATA-06) : `notifyPaymentToggled`, seul déclencheur appelé hors `apiCrud`, n'avait pas la garde `isLocalEnv()` ; un test local prévenait la famille. La garde est ajoutée dans `useRentalModals.handleTogglePayment`.
- **Double clic sur le vote d'une suggestion** (ROADMAP DATA-06) : `SuggestionsPage.handleVote` ignore un second clic tant que le premier vote est en cours (le « lire puis écrire » de `setSuggestionVote` n'est pas atomique ; la contrainte unique `(message_id, member_id)` existe déjà en base).

### Modifié

- `isLocalEnv()` centralisé dans `src/utils/env.ts` (ROADMAP FE-08) : `apiCrud.ts` et `emailNotifications.ts` en avaient chacun une copie au comportement différent (l'email de bienvenue ignorait `VITE_DISABLE_PUSH_IN_DEV`).

## [0.3.70] - 2026-12-10

### Corrigé

- **Un paiement saisi pendant qu'une location était en cours de modification était annulé** (ROADMAP DATA-07) : le formulaire renvoyait toute la ligne, `isPaid` compris tel qu'il était à l'ouverture, et le trigger annulait alors les revenus.
  - nouvelle fonction `buildRentalChanges` (`rentalUtils.ts`) : seuls les champs du formulaire réellement modifiés partent en base ; le paiement n'en fait jamais partie (il a son propre bouton) ; les dates sont comparées comme des instants, `null` et `undefined` comme « vide » ;
  - `useRentalModals.handleSubmit` n'appelle plus `updateRental` si rien n'a changé (toast « Aucune modification ») ;
  - tests ajoutés.

### Documentation

- `supabase/schema.sql` régénéré après la migration `20261210160000` ; `CLAUDE.md` pointe sur cette migration ; ROADMAP DATA-08 marqué appliqué.

## [0.3.69] - 2026-12-10

### Corrigé

- **Revenu conservé après suppression ou refus d'une location payée** (ROADMAP DATA-08), migration `20261210160000_rental_removal_voids_income.sql` :
  - supprimer une location annule (`voided_at`) ses revenus dans les Finances, avant que la clé étrangère ne les détache (trigger `trg_void_rental_income_on_delete`) ;
  - refuser une location payée la repasse « non payée » et annule ses revenus (trigger `trg_void_rental_income_on_reject`).

### Modifié

- **Suppression d'une location payée ou terminée réservée aux validateurs** (décision D3) :
  - policies `rentals_owner_delete_own_scope` et `rentals_sub_member_delete_own_scope` : un propriétaire non validateur ou un membre ne peut plus supprimer une location payée ou terminée ; il peut toujours annuler une demande non payée ;
  - `getRentalActionPermissions` applique la même règle (bouton « Supprimer » masqué) ;
  - la confirmation de suppression d'une location payée précise que son paiement sera annulé dans les Finances.
- `deleteRental` vérifie qu'une ligne a bien été supprimée (`delete().select("id")`) : une suppression refusée par la RLS ne supprimait rien en silence, l'app affichait pourtant « Location supprimée » et envoyait les notifications. Elle lève désormais `SERVICE_ERROR_MESSAGES.rentalNotDeleted`, sans notifier (tests ajoutés).

### Documentation

- `.github/copilot-instructions.md` : règles de suppression et d'annulation des revenus.

## [0.3.68] - 2026-12-10

### Ajouté

- **Alerte de chevauchement** (ROADMAP DATA-09, décision D1 : avertir sans bloquer) : le formulaire de location signale les locations en attente ou confirmées qui chevauchent les dates choisies (`findOverlappingRentals`, composant `RentalOverlapWarning`). L'enregistrement reste possible ; deux séjours qui se suivent (fin = début) ne sont pas signalés.

### Modifié

- **Déplacer une location confirmée la repasse en attente** (ROADMAP DATA-10, décision D2) :
  - migration `20261210140000_restricted_rental_date_change_requeues.sql` : pour un membre ou un propriétaire non validateur, la garde `restricted_rental_update_is_safe` exige le statut `pending` quand les dates d'une location confirmée changent ;
  - l'application repasse alors la location en attente (`requiresRevalidation`), ce qui prévient les validateurs (push + email « demande en attente ») ; le formulaire l'annonce avant l'enregistrement ;
  - les admins et validateurs déplacent toujours les dates sans changer le statut.

### Corrigé

- **Champ vidé jamais enregistré** (ROADMAP DATA-04) : `mapRentalToDb` envoie `null` quand `subMemberId` ou `notes` sont présents mais vides. Effacer les notes, retirer le membre « Famille & Amis » ou changer de propriétaire (ce qui détache l'ancien membre) est désormais bien enregistré. Une clé absente d'une mise à jour partielle ne touche toujours pas la colonne.
- **Formulaire de location** : en modification, le champ « Famille & Amis » est figé pour un propriétaire non validateur ou un membre, que la base n'autorise pas à changer ce rattachement (au lieu d'une erreur à l'enregistrement).

### Technique

- Tests du mapper de location (membre rattaché et notes), des chevauchements et de la règle de revalidation : 71 tests.

## [0.3.67] - 2026-12-10

### Ajouté

- **Tests automatisés avec Vitest** (ROADMAP OPS-01) :
  - `npm test` (et `npm run test:watch`), configuration dans `vite.config.ts` (environnement Node, fuseau `Europe/Paris`) ; étape « Run tests » ajoutée à la CI ;
  - premiers tests de la logique pure : calculs financiers, tarifs et durées, permissions, mappers (dont le filtrage des liens de notification), valeurs initiales du formulaire de location, `updateRental` avec un client Supabase simulé ;
  - fabriques de données de test dans `src/test/factories.ts`.

### Corrigé

- **Fiche de location périmée après une action** (ROADMAP DATA-02) : la fiche est relue dans la liste à jour après chaque rechargement (`selectedId` + `findRentalById`) ; « Modifier » part toujours de l'état à jour et ne réécrit plus un ancien statut ou paiement.
- **Changements de statut en double** (ROADMAP DATA-03) :
  - re-sélectionner le statut actuel ne fait plus rien ;
  - `updateRental` reçoit le statut précédent et ne modifie la base que si elle a encore ce statut ; sinon, message clair et aucune notification ;
  - `maybeSingle()` remplace `single()` : une location introuvable ou non modifiable donne un message compréhensible.
- **Double clic sur le statut ou le paiement** (ROADMAP DATA-06, en partie) : une action déjà en cours sur une location n'est pas relancée.
- **Montant « à venir » d'une location terminée sans total final** : les Finances reprennent tarif + électricité, comme le trigger de paiement (ROADMAP DATA-01).

### Documentation

- `CLAUDE.md` et `README.md` : commandes de test et étape CI.

## [0.3.66] - 2026-12-10

### Corrigé

- **Paiements de location enregistrés à 0 €** (ROADMAP DATA-01) :
  - migration `20261210120000_rental_payment_amount_fallback.sql` : quand le total final n'est pas renseigné, le trigger `sync_rental_financial_transaction` reprend le tarif + l'électricité au lieu de 0 € ; une location gratuite (tarif à 0 €) reste à 0 € ;
  - formulaire de location : une location terminée est enregistrée avec son total final (tarif + électricité) même si les montants n'ont pas été retouchés ;
  - fiche de location : « Marquer comme payé » n'est proposé que pour une location terminée, comme sur la carte ; « Annuler le paiement » reste toujours disponible.
- **Tarif à 0 € recalculé à la modification** (ROADMAP DATA-05) : une location gratuite (travaux, séjour offert) garde son tarif de 0 € quand on la modifie ; le tarif automatique n'est appliqué que si aucun tarif n'est fourni.

## [0.3.65] - 2026-12-10

### Sécurité

- **Destinataires des notifications push encadrés** (Edge Function `send-push`, ROADMAP SEC-06) :
  - seuls les membres autorisés reçoivent des notifications, y compris pour l'envoi à tous ; les destinataires sont résolus via `members.auth_user_id`, et `auth.admin.listUsers` ne sert plus qu'en secours ;
  - le ciblage direct par identifiant de compte (`userId`, `userIds`, `ownerUserId`, `editorUserId`) est réservé aux appels internes, et l'envoi à tous (`topic: "all"`) aux admins ;
  - `memberEmails` est limité à 50 adresses ; la réponse ne renvoie plus la liste des emails non résolus (seulement un compteur dans les logs) ;
  - un compte non autorisé doit avoir sa fiche membre pour signaler sa demande d'accès, et ne peut prévenir les validateurs qu'une fois par 24 h.

### Technique

- `pushService.ts` : suppression de la lecture de `unresolvedMemberEmails`, qui n'est plus renvoyé.
- `.github/copilot-instructions.md` : règles d'adressage de `send-push` mises à jour.

## [0.3.64] - 2026-12-10

### Sécurité

- **Identité des membres réservée aux admins** (ROADMAP SEC-04) :
  - migration `20261210100000_owner_editor_cannot_change_member_identity.sql` : la garde `owner_editor_member_update_is_safe` refuse désormais qu'un validateur modifie le compte de connexion lié (`auth_user_id`) d'un membre, ou l'email d'un membre déjà autorisé ; la fonction n'est plus exécutable par `anon` ;
  - formulaire membre : le champ email d'un membre autorisé est grisé pour les non-admins, avec une explication.

## [0.3.63] - 2026-12-10

### Sécurité

- **Notification de déploiement protégée par un secret** (ROADMAP SEC-05) :
  - Edge Function `notify-deploy` : refuse tout appel sans l'en-tête `x-deploy-secret` correct (secret `NOTIFY_DEPLOY_SECRET`, comparaison en temps constant) ;
  - `ci.yml` envoie ce secret (secret GitHub `NOTIFY_DEPLOY_SECRET`) et saute l'étape proprement s'il n'est pas configuré.

### Corrigé

- **Appels internes entre Edge Functions** : `notify-deploy` (vers `send-push`) et `inactive-login-reminder` (vers `send-email`) envoient désormais explicitement l'en-tête `Authorization` avec la clé service-role. `notify-deploy` utilisait `supabase-js@2` non figé : la version servie par esm.sh n'ajoutait plus cet en-tête, et `send-push` refusait l'appel. Version figée à `2.57.4`, comme les autres fonctions.

### Documentation

- **README** : secrets `NOTIFY_DEPLOY_SECRET` (Supabase et GitHub) ajoutés.

## [0.3.62] - 2026-12-09

### Sécurité

- **Liens des notifications limités à l'application** (ROADMAP SEC-02) :
  - Edge Function `send-push` : seuls les chemins relatifs internes (`/…`) sont conservés comme lien ; le payload est validé (type connu, titre et texte obligatoires, longueurs limitées) ; l'appelant est authentifié avant la lecture de la requête ; les requêtes invalides renvoient 400 ;
  - application : nouvel utilitaire `src/utils/safeUrl.ts` (`toSafeInternalUrl`), appliqué dans `mapUserNotificationFromDb` et avant l'ouverture d'un lien depuis le centre de notifications ;
  - service worker (`public/sw.js`) : un lien hors de l'application est remplacé par la page d'accueil, à la réception comme au clic.

- **Inscription : la demande d'accès doit correspondre au compte connecté** (ROADMAP SEC-03) :
  - migration `20261209130000_members_bootstrap_insert_requires_auth_email.sql` : la policy `members_insert_own_bootstrap_row` exige à la fois l'identifiant et l'email de la session ;
  - `createMember` ne complète plus qu'une demande en attente en cas de doublon d'email ; un membre déjà autorisé n'est jamais écrasé.

## [0.3.61] - 2026-12-09

### Sécurité

- **Envoi d'emails renforcé** (Edge Function `send-email`, ROADMAP SEC-01) :
  - l'appelant doit être un membre autorisé (session valide) ou un appel interne service-role ;
  - les destinataires sont limités aux membres autorisés de la base ;
  - l'envoi sans tenir compte des préférences (bienvenue, relance) est réservé aux admins ;
  - un email distinct est envoyé à chaque destinataire ;
  - les requêtes sont validées (types, tailles, 50 destinataires au maximum) ;
  - la réponse ne renvoie plus que des compteurs.

### Modifié

- **Notifications par email activées par défaut** (opt-out) :
  - migration `20261209120000_email_notifications_enabled_by_default.sql` : défaut de `members.email_notifications_enabled` passé à `true`, et activation pour les membres en attente ou révoqués qui l'avaient à `false` ;
  - les formulaires de création de membre (`MemberForm`, création rapide d'un membre « Famille & amis ») créent désormais les membres avec les emails activés ;
  - chaque membre peut toujours les désactiver depuis son profil.

### Documentation

- **README** : nouvelle section « Emails : quand, par qui, pour qui », avec les cas d'envoi, les déclencheurs, les destinataires, les conditions et comment vérifier un envoi.

### Technique

- **Scripts npm** : `supabase:push:dry` (simulation) et `supabase:push` (application) vérifient le projet lié, puis lancent `supabase db push --remote`.
- **`supabase/config.toml`** : réglage `verify_jwt` déclaré explicitement pour chaque Edge Function, pour que les déploiements via la CLI conservent le comportement actuel.

## [0.3.60] - 2026-12-09

### Technique

- **Synchronisation local ↔ Supabase** : relevé de l'état de la production. Les 6 migrations locales sont toutes appliquées (`supabase migration list --remote`). Le code des 5 Edge Functions déployées est identique au code local (`supabase functions download --use-api`).
- **Edge Functions versionnées** : `.gitignore` inclut maintenant `supabase/functions/*/*.ts`. `send-email`, `calendar-ics` et `inactive-login-reminder`, qui n'existaient que sur le poste local, entrent dans le dépôt (ROADMAP SEC-08).
- **`supabase/schema.sql` régénéré** depuis la production (`supabase db dump --remote`, schéma seul), complété par le bucket et les policies Storage (ROADMAP DB-01). Le fichier intègre désormais :
  - les policies du forum (anciennement dans `feedback.sql`, non versionné) ;
  - la policy de suppression des échéanciers et la garde de réactivation des migrations du 30/10.

  Il ne contient plus de `drop table … cascade`. L'en-tête documente la régénération sans Docker.

- **Config Supabase CLI** (commit `b21666f`) : `supabase/config.toml` et `supabase/.gitignore` sont versionnés. La devDependency `supabase` est retirée au profit de la CLI globale. Ajout de `scripts/supabase-project.cjs` et des scripts `npm run supabase:check`, `supabase:link` et `supabase:migrations`.

### Documentation

- **Audit et feuille de route** : nouveau `ROADMAP.md`, avec les sujets priorisés, le suivi de l'audit d'août 2026 et un journal des évolutions.
- **README réécrit** :
  - fonctionnalités à jour (Finances, Suggestions, page publique) ;
  - stack et schémas d'architecture Mermaid ;
  - tables de la base et Edge Functions ;
  - variables d'environnement et secrets ;
  - workflow des migrations et processus de release.
- **`CLAUDE.md`** : guide pour les assistants IA (commandes, architecture, conventions, règles Supabase).

## [0.3.59] - 2026-11-02

### Ajouté

- **Création de mouvements depuis le tableau** : ajout d’une ligne de saisie directe pour les éditeurs, avec date, type, catégorie, description, propriétaire facultatif et montant. Le bouton d’ajout reste disponible sur mobile.
- **Totaux annuels** : ajout d’une ligne de totaux en bas de chaque colonne du récapitulatif financier, également accessible dans la vue mobile.

### Amélioré

- **Période financière** : sélecteur compact et responsive, bouton « Aujourd’hui », navigation précédente/suivante par mois ou par année et désactivation du bouton lorsque la période courante est sélectionnée.
- **Synthèse financière** : période affichée directement dans les titres des cartes et cumul expliqué comme un total depuis le début du suivi.
- **Vocabulaire financier** : remplacement de « Prévisions » et « Prévisionnel » par « À venir » dans l’interface.
- **Navigation financière** : onglets visuellement distincts, avec un panneau relié à l’onglet actif.
- **Type du nouveau mouvement** : synchronisation avec le filtre « Revenus » ou « Dépenses ».

## [0.3.58] - 2026-10-30

### Amélioré

- **Récapitulatif mensuel (FinancialYearBreakdown)** : refactorisation complète du tableau avec architecture par colonnes (`ColumnKind`: actual | balance | forecast).
- **Montants à zéro** : affichage grisé (`font-normal text-gray-300`) pour réduire le bruit visuel, montants non-zéro en police plus marquée avec couleur sémantique.
- **Lignes alternées** : fond `bg-gray-50` sur une ligne sur deux pour meilleure lisibilité.
- **En-têtes groupés** : sections « Reçus » (4 colonnes) et « Prévisionnel » (2 colonnes) avec `colSpan` et styles distincts.
- **Mois sélectionné** : mise en surbrillance (`bg-primary-50` + `border-l-4 border-primary-600`) et attribut `aria-current="date"`.
- **Vue mobile** : réorganisation en deux sections groupées (colonnes réelles puis prévisionnelles dans un encadré amber).

### Technique

- **Architecture par colonnes** : définition centralisée `COLUMNS` (7 colonnes), séparation `ACTUAL_COLUMNS` / `FORECAST_COLUMNS`, helpers `amountClass()`, `headerCellClass()`, `bodyCellClass()`.
- **Types** : `ColumnKind`, `Column` interface avec `startsGroup` pour le regroupement d'en-têtes.
- **Responsive** : table desktop (`sm:block`) + liste mobile (`sm:hidden`) avec sections sémantiques.

## [0.3.57] - 2026-10-30

### Amélioré

- **Navigation financière sur mobile** : les onglets s’affichent sur deux colonnes avec des zones tactiles plus grandes et un focus clavier visible.
- **Mouvements financiers** : filtres par type, catégorie et propriétaire, appliqués aussi à l’historique des mouvements retirés.
- **Versements récurrents** : affichage des échéances sous forme de cartes sur mobile et ordinateur; les configurations peuvent être modifiées, arrêtées ou supprimées lorsqu’aucun versement n’a été enregistré.
- **Configuration des versements** : déplacement du bouton d’ajout dans la section « Configurations enregistrées ».

### Technique

- **Supabase** : ajout d’une politique RLS permettant aux éditeurs et administrateurs de supprimer uniquement les configurations de versements sans mouvement associé.

## [0.3.56] - 2026-10-27

### Amélioré

- **Navigation financière sur mobile** : les onglets s’affichent sur deux colonnes avec des zones tactiles plus grandes et un focus clavier visible.
- **Mouvements financiers** : filtre d’affichage par revenus, dépenses ou tous les mouvements, appliqué aussi à l’historique des mouvements retirés.

## [0.3.55] - 2026-10-26

### Ajouté

- **Gestion des finances** : nouvelle page avec synthèse annuelle ou mensuelle, revenus encaissés, dépenses, soldes, prévisions locatives et suivi des versements des propriétaires.
- **Mouvements financiers** : création, modification et archivage des revenus et dépenses, avec catégorie, date, description facultative et association facultative à un propriétaire.
- **Versements récurrents** : configuration par propriétaire, montant, fréquence et période; les échéances sont calculées sans créer automatiquement d’encaissement. L’enregistrement d’un versement reçu crée un mouvement associé au propriétaire et à son échéance.
- **Catégories financières** : catégories par défaut et personnalisées; les éditeurs peuvent ajouter, renommer, désactiver et réactiver les catégories. Les catégories automatiques « Locations » et « Versements des propriétaires » restent protégées.
- **Détail des virements locatifs** : chaque paiement est présenté comme un virement groupé avec ses parts « Location » et « Électricité ». La somme conserve exactement `total_price`; les écarts d’arrondi restent inclus dans la part location.
- **Accès à la location** : le lien d’un virement locatif ouvre la location correspondante.

### Sécurité

- **RLS financière** : lecture financière réservée aux propriétaires et administrateurs; écritures et configurations réservées aux propriétaires éditeurs et administrateurs.
- **Lien propriétaire** : validation en base du propriétaire associé aux mouvements, avec rattachement automatique pour les locations et versements récurrents.

### Technique

- **Migrations Supabase** : ajout des tables de catégories, mouvements financiers et configurations de versements; migration des paiements locatifs existants, ventilation location/électricité et association des mouvements à leurs propriétaires.
- **Calculs financiers** : centralisation des soldes et totaux en centimes; les revenus prévisionnels et les échéances attendues restent distincts des montants encaissés.
- **Interface** : page financière organisée en onglets « Synthèse », « Mouvements », « Versements » et « Catégories »; échéances regroupées par mois avec détail dépliable.

## [0.3.54] - 2026-09-02

### Amélioré

- **SuggestionMessageCard** : affichage du prénom et du nom complets de l’auteur.
- **Suggestions sur mobile** : ajout d’une liste de sélection des catégories, plus compacte que les badges.
- **État vide des suggestions** : affichage de l’invitation à publier uniquement pour les membres autorisés à créer un message.
- **Nouveautés** : affichage des versions dans l’ordre chronologique, de la plus ancienne à la plus récente.

### Technique

- **CI** : l’appel à l’Edge Function `notify-deploy` est maintenant limité aux commits qui changent la version de `package.json`.

## [0.3.53] - 2026-09-02

### Ajouté

- **Suggestions** : ajout de catégories resserrées et de descriptions contextuelles, avec compteurs de messages et tri par activité.
- **Tableau de bord** : ajout d'un accès direct à la page Suggestions avec le nombre global de messages.
- **Saisie enrichie** : réutilisation de l'éditeur Markdown de la page Présentation pour les nouveaux sujets, les réponses et les modifications.
- **Votes** : remplacement du vote positif/négatif par un soutien binaire représenté par un cœur, avec compteur de soutiens.

### Amélioré

- **Suggestions** : affichage par défaut de la catégorie `local`, formulaire de nouveau sujet repliable lorsque la catégorie contient déjà des messages et défilement automatique vers les formulaires ouverts.

## [0.3.52] - 2026-09-01

### Ajouté

- **Catégories visibles** : un badge de catégorie est affiché sur chaque message lorsque toutes les suggestions sont consultées.
- **Liens dans les suggestions** : les adresses web incluses dans un message sont désormais cliquables et s'ouvrent dans un nouvel onglet.

### Technique

- **`services/suggestionCategories.ts`** : ajout du mapping de variantes des badges de catégories.
- **`SuggestionMessageCard.tsx`** : affichage conditionnel du badge de catégorie et rendu des URL sous forme de liens sécurisés.

## [0.3.51] - 2026-09-01

### Ajouté

- **Page Suggestions** : nouvel espace permettant aux membres de publier des messages classés par catégorie (Équipement de la maison, Gestion des locations, Bons plans, Autre), de répondre à un message existant, de voter (+1/-1) et de modifier/supprimer leurs propres messages.
- **Permissions** : règles d'édition/suppression des suggestions ajoutées à `services/permissions.ts`.

### Technique

- **`types.ts` / `dbTypes.ts`** : ajout des types `SuggestionCategory`, `SuggestionMessage`, `SuggestionVote` (app et DB).
- **`services/api.ts` / `apiCrud.ts` / `apiMappers.ts`** : ajout de `fetchSuggestionMessages`, `fetchSuggestionVotes`, `createSuggestionMessage`, `updateSuggestionMessage`, `deleteSuggestionMessage`, `setSuggestionVote` avec mappers dédiés.
- **`services/suggestionCategories.ts`** : référentiel des catégories de suggestions (liste + libellés).
- **`services/messageCatalog.ts`** : ajout des textes de toasts pour les actions sur les suggestions.
- **`components/suggestions/`** : nouveaux composants `SuggestionMessageForm`, `SuggestionMessageList`, `SuggestionMessageCard`.
- **`pages/SuggestionsPage.tsx`** : nouvelle page intégrée au routing (`App.tsx`, `AppShellLayout.tsx`, `AppViewRouter.tsx`).
- **`supabase/schema.sql`** : nouvelles tables pour les messages et votes de suggestions.

## [0.3.50] - 2026-07-20

### Corrections

- **Demandes de location (owner non-validateur / membre)** : sécurisation du payload de création pour respecter strictement les contraintes RLS Supabase (`pending`, prix auto, champs post-séjour vides), afin d'éviter les rejets `42501` intermittents.
- **Diagnostics d'erreur** : enrichissement des erreurs affichées et partagées avec des métadonnées techniques utiles (référence opération, timestamp, page, statut quand disponible) pour faciliter le support.

### Technique

- **`useRentalModals.ts`** : normalisation serveur-friendly du payload `createRental` pour les profils restreints avant envoi à Supabase.
- **`appError.ts` / `types.ts`** : extension du modèle d'erreur (`status`, `operationId`, `timestamp`, `page`) et enrichissement du format de partage.
- **`ErrorDisplay.tsx` / `ErrorModal.tsx`** : affichage des diagnostics supplémentaires sans ajouter de nouveaux boutons.

## [0.3.49] - 2026-06-29

### Corrigé

- **Notifications & Emails** : Correction d'un bug envoyant des notifications push ("Séjour terminé — Récapitulatif") et des emails ("Séjour clôturé") en doublon/triplon lors de la modification par un administrateur d'un séjour déjà au statut `completed`. Ajout d'une condition stricte de changement d'état (`updates.status !== previousStatus`) dans `updateRental`.

## [0.3.48] - 2026-06-16

### Corrections

- **Dates réelles du séjour** : correction d'un bug où `actual_start_date` et `actual_end_date` étaient sauvegardées en base avec les dates par défaut du formulaire (prochain dimanche au moment de la création), indépendamment des dates réelles saisies — les dates réelles ne sont plus pré-remplies à la création et s'initialisent uniquement au moment du passage en statut `Terminé`

## [0.3.47] - 2026-06-02

### Corrections

- **Carte membre** : la ligne d'information "Relance inactivité" n'est plus affichée pour les membres sans adresse email, afin d'éviter une information inutile

## [0.3.46] - 2026-06-02

### Ajouts

- **Relance des membres inactifs** : mise en place d'un envoi automatique d'email pour les membres qui ne se sont pas connectés depuis X jours (configurable)
- **Lien adapté au type de compte** : l'email inclut un lien de connexion pour tous, et ajoute un lien de réinitialisation du mot de passe pour les comptes email/mot de passe

### Technique

- **Edge Function** : ajout de `supabase/functions/inactive-login-reminder` avec paramètres `inactiveDays`, `reminderCooldownDays`, `limit` et mode `dryRun`
- **Anti-spam** : ajout du champ `members.last_inactive_reminder_at` + index pour éviter les relances trop fréquentes
- **Migration SQL** : ajout de `supabase/migrations/20260602_add_last_inactive_reminder_at.sql`
- **Automatisation** : ajout du workflow GitHub `.github/workflows/inactive-login-reminder.yml` (cron quotidien + déclenchement manuel)

## [0.3.45] - 2026-06-02

### Améliorations

- **Formulaire location (création de membre)** : la création de membre est désormais déclenchée par un bouton explicite **"Ajouter un membre"** au lieu du lien implicite dans la liste de recherche
- **Parcours guidé** : les champs **Famille & Amis** et **Ajouter un membre** ne s'affichent qu'après sélection d'un propriétaire, pour un usage plus simple en étapes
- **Aide utilisateur** : ajout d'un encart d'explication quand un propriétaire est choisi pour mieux comprendre quand sélectionner un membre existant ou en créer un nouveau
- **Soumission de demande** : le bouton **Envoyer la demande** est désactivé tant qu'aucun propriétaire n'est sélectionné

### Corrections

- **Permissions formulaire location** : correction d'un blocage qui grisait à tort la section **Famille & Amis** pour certains propriétaires lors de la création/édition

### Technique

- **`RentalDialogs`** : `canEdit` du formulaire est maintenant basé sur le vrai droit d'édition de la location (`canEdit`) et non sur le droit de changement de statut
- **Nettoyage props** : suppression de la prop `createWithAnyStatus` devenue inutile dans `RentalDialogs` et ses appels (`RentalsPage`, `CalendarPage`)

## [0.3.44] - 2026-04-24

### Ajouts

- **Ajout à l'agenda depuis les cards** : chaque carte de réservation propose désormais deux actions distinctes : `Google` et `Autres agendas`
- **Support multi-agendas** : génération de fichier `.ics` pour Apple Calendar / Outlook / Thunderbird via un lien dédié
- **Emails de confirmation enrichis** : les emails de statut `confirmed` incluent les liens `Google Agenda` et `Autres agendas (.ics)`

### Corrections

- **Cloche notifications push** : la cloche (activer/désactiver) disparaît et réapparaît immédiatement dans la barre de navigation sans refresh de page, en cohérence avec le bouton enveloppe des notifications email
- **Synchronisation multi-instances** : toutes les instances de `usePushNotifications` se synchronisent via un `CustomEvent` (`push-subscription-changed`) — même principe que `useEffect` sur `currentMember.emailNotificationsEnabled`
- **Mobile** : le cluster `UserMenuCluster` utilise `w-auto` en mode compact pour ne pas déborder sur mobile
- **`NotificationToggle`** : ajout de la prop `showWhen` (`"subscribed"` | `"unsubscribed"`) alignée sur le pattern de `UserEmailNotificationsToggle`
- **Localisation d'événement** : l'adresse du séjour est maintenant `235 Rte Patrick Zedda, 83500 La Seyne-sur-Mer` (au lieu d'un lien app)
- **Statut en français dans l'événement** : le champ statut s'appuie sur `RENTAL_STATUS_LABEL_MAP` (ex: `Confirmé`)
- **Lien app de l'événement** : le lien "Voir dans l'application" pointe vers `?view=rentals&status=...` pour éviter l'ouverture d'un mois calendrier non pertinent

### Technique

- **`services/calendarEvent.ts`** : nouveau service central réutilisable (payload événement, lien Google, contenu ICS, URL publique ICS)
- **Invités d'événement** : en sous-location, le propriétaire est ajouté en `attendee` quand son email est disponible
- **`supabase/functions/calendar-ics/index.ts`** : nouvelle Edge Function publique (`--no-verify-jwt`) qui sert un `.ics` via URL HTTPS pour compatibilité clients mail (notamment Apple Mail)
- **`components/app/DebugImpersonationBanner.tsx`** : le test email `Location confirmée` utilise le même pipeline agenda que le flux métier

---

## [0.3.43] - 2026-04-21

### Ajouts

- **Email de bienvenue** : un email est automatiquement envoyé à un membre lors de l'activation de son accès — le membre reçoit un email de bienvenue avec un lien pour se connecter, même si le membre n'a pas encore activé les notifications email
- **Détection Gmail** : le message de connexion dans l'email de bienvenue est adapté selon l'adresse (Google pour `@gmail.com`, email/mot de passe sinon)
- **Lien owner** : si le membre est rattaché à un propriétaire (`sub_member`), son nom est mentionné dans l'email de bienvenue

### Technique

- **`emailTemplates.ts`** : ajout de `welcomeTemplate` avec paramètres `firstName`, `lastName`, `ownerName?`, `email?`
- **`emailNotifications.ts`** : ajout de `notifyEmailMemberAuthorized` — fire-and-forget, protégé en mode dev/localhost, utilise `directEmails` (bypass du filtre `email_notifications_enabled`)
- **`supabase/functions/send-email/index.ts`** : nouveau champ `directEmails?` dans le payload — envoi direct sans filtre `email_notifications_enabled`, avec résolution du nom en base si disponible
- **`emailService.ts`** : `invokeEmailSend` supporte `directEmails`, garde corrigée pour ne pas bloquer les envois purement directs
- **`MembersPage.tsx`** : appel à `notifyEmailMemberAuthorized` dans `handleAuthorizeFromForm` et `onToggleAuthorization` (case à cocher)
- **`DebugImpersonationBanner.tsx`** : ajout du type «Bienvenue — accès activé» dans le sélecteur de test email admin

---

## [0.3.42] - 2026-04-21

### Ajouts

- **Emails transactionnels** : envoi automatique d'emails (via Brevo) lors des actions importantes sur les locations (nouvelle demande, changement de statut, clôture, suppression)
- **Préférence email** : champ `email_notifications_enabled` ajouté au profil membre (défaut : `false`)
- **Toggle email** : bouton icône `Mail`/`MailX` dans le header de la carte profil pour activer/désactiver les emails — visible uniquement si un email est renseigné sur le compte
- **Regroupement destinataires** : un seul appel Brevo par groupe d'audience (validateurs, observateurs) pour éviter les envois multiples
- **Filtrage côté serveur** : la Edge Function filtre les membres avec `email_notifications_enabled = true` avant chaque envoi — zéro email inutile

### Technique

- **`supabase/functions/send-email/index.ts`** : Edge Function Deno — filtre les destinataires, envoie via l'API Brevo v3, logs structurés, CORS, auth Bearer
- **`services/emailTemplates.ts`** : templates HTML inline + texte brut pour chaque événement (`newRentalTemplate`, `statusChangeTemplate`, `completedTemplate`, `deletedRentalTemplate`) — messages personnalisés par rôle (owner / sub_member / validator / observer)
- **`services/emailService.ts`** : wrapper fire-and-forget `invokeEmailSend` sur la Edge Function `send-email`
- **`services/emailNotifications.ts`** : orchestrateur miroir de `rentalNotifications.ts` — mêmes audiences, mêmes déclencheurs, templates email
- **`hooks/useEmailNotifications.ts`** : hook gérant le toggle email via `updateMember` avec état local optimiste
- **`components/ui/userInfo/UserEmailNotificationsToggle.tsx`** : composant bouton Mail/MailX
- **`components/ui/userInfo/UserInfoHeader.tsx`** : intègre le toggle email aux côtés du toggle push
- **`services/apiCrud.ts`** : appels `notifyEmailNewRental`, `notifyEmailStatusChange`, `notifyEmailCompleted`, `notifyEmailDeletedRental` ajoutés en parallèle des appels push
- **`supabase/schema.sql`** : colonne `email_notifications_enabled boolean NOT NULL DEFAULT false` intégrée directement dans la définition de la table `members` (migration correspondante supprimée)

## [0.3.41] - 2026-04-20

### Ajouts

- **Calendrier** : affichage des jours fériés français (calcul algorithmique) et des vacances scolaires Zone A (API data.education.gouv.fr) dans chaque cellule, sur desktop et mobile
- **Calendrier** : toggles Fériés/Vacances visibles sur mobile (barre de navigation sur deux lignes sur petit écran)
- **Calendrier** : badges fériés et vacances repositionnés sur la ligne du numéro de jour dans chaque cellule desktop
- **Calendrier** : légende des codes couleurs affichée sous le calendrier
- **Accessibilité / daltonisme** : refonte complète de la palette de couleurs des statuts et événements — optimisée pour la deutéranopie, sans toggle, par défaut pour tous

### Technique

- **`frenchPublicHolidays.ts`** : calcul des 11 jours fériés via algorithme de Pâques (Meeus/Jones/Butcher)
- **`schoolHolidaysService.ts`** : fetch Zone A depuis l'API officielle, pagination, dédoublonnage par jour, cache mémoire session
- **`useCalendarEvents.ts`** : hook combinant jours fériés + vacances, map `YYYY-MM-DD → CalendarEvent[]`
- **`CalendarCell`** : badges événements sur la même ligne que le numéro du jour, `flex-1` pour éviter la troncature
- **`CalendarView`** : couleurs des toggles identiques aux badges cellules et légende
- **`rentalStatus.ts`** : palette statuts — En attente (gris), Confirmé (bleu), Terminé (vert `green-200`), Rejeté (rouge `red-200`) — cohérente sur toutes les maps (`TEXT_COLOR`, `TEXT_COLOR_SUBTLE`, `BG_COLOR`, `BADGE_COLOR`)
- **`Badge.tsx`** : variants `warning` / `success` / `danger` / `default` alignés sur la nouvelle palette

## [0.3.40] - 2026-04-07

### Améliorations

- **Erreurs** : un bouton de partage a été ajouté sur les erreurs détaillées pour permettre d'envoyer rapidement les informations utiles via le système de partage du téléphone ou de l'ordinateur

### Technique

- **Partage natif** : ajout d'un composant `ErrorShareButton` branché sur les erreurs inline et modales, avec fallback copie si le partage natif n'est pas disponible

## [0.3.39] - 2026-04-07

### Corrections

- **Paiement** : correction d'un blocage qui empêchait un propriétaire validateur de confirmer le paiement d'une location hors de son ancien périmètre restreint
- **Erreurs UI** : les messages d'erreur remontés lors des actions sur les locations affichent maintenant des informations plus détaillées pour faciliter le diagnostic

### Technique

- **Supabase / RLS** : assouplissement des policies `rentals` pour donner aux propriétaires validateurs le périmètre global attendu sur les insertions, modifications et suppressions
- **Debug erreurs** : ajout d'un helper `appError.ts` pour normaliser les erreurs applicatives et afficher le code, les détails, l'indice éventuel et le contexte utile dans l'interface

## [0.3.38] - 2026-04-07

### Corrections

- **Permissions locations** : correction d'un bug qui limitait à tort les propriétaires validateurs à leurs seules locations, alors qu'ils doivent pouvoir modifier l'ensemble des locations dans l'application

### Technique

- **Permissions** : mise à jour de `permissions.ts` pour donner un périmètre global aux owners validateurs sur les actions location, et ajustement du filtre propriétaire par défaut dans `RentalsPage.tsx`

## [0.3.37] - 2026-04-07

### Améliorations

- **Debug admin** : un mode "afficher l'application en tant que" a été ajouté en développement pour permettre à un administrateur de simuler les vues et permissions d'un autre membre pendant les tests

### Technique

- **Debug impersonation** : ajout d'un bandeau dédié dans l'application avec persistance locale du membre simulé, en conservant la session Supabase réelle et en limitant l'accès à cette fonctionnalité aux seuls admins en environnement de développement

## [0.3.36] - 2026-04-06

### Améliorations

- **Notifications** : les notifications de location précisent maintenant qui a effectué l'action concernée (création de demande, validation, refus, remise en attente, clôture, suppression, paiement)
- **Dashboard** : un encart indique désormais qui est actuellement à La Petite Maison, avec un message compact précisant aussi jusqu'à quand la maison est libre quand personne n'y séjourne
- **Dashboard** : les libellés des séjours en cours ont été rendus plus naturels pour les sous-locations afin d'améliorer la lisibilité du résumé
- **Navigation** : l'encart "Page public" de la sidebar a été ajusté pour un alignement visuel plus propre entre l'icône et le texte

### Technique

- **Notifications** : enrichissement de `rentalNotifications.ts` avec une résolution du membre courant connecté et une annotation contextuelle des messages envoyés selon le type d'action
- **Dashboard** : `DashboardStats.tsx` calcule désormais explicitement les séjours en cours à partir des locations confirmées et des dates effectives, puis génère un résumé dédié pour l'encart de présence

## [0.3.35] - 2026-04-06

### Améliorations

- **Connexion** : l'écran de connexion met désormais en avant l'accès avec Google pour orienter plus clairement les utilisateurs vers la bonne méthode de connexion
- **Connexion** : l'accès par email est replié dans un panneau dédié pour alléger l'interface et éviter les créations de compte involontaires avec une adresse Google
- **Page de présentation** : un encart visible a été ajouté sur l'écran de connexion pour inviter les personnes extérieures à la famille à consulter directement la page de présentation
- **Navigation** : les liens vers la page de présentation ouvrent maintenant la page dans l'onglet courant depuis l'application et l'écran de connexion

### Technique

- **UI login** : ajout d'une icône Google dédiée, d'un état local `isEmailExpanded` et réorganisation du composant `LoginView` pour séparer plus nettement les parcours Google et email
- **Navigation UI** : harmonisation des liens `/presentation` dans `LoginView` et `AppShellLayout` avec une ouverture en `target="_self"`

## [0.3.34] - 2026-04-06

### Améliorations

- **Permissions locations** : application de règles d'action plus fines selon le rôle et le périmètre réel de la location (admin, propriétaire, membre rattaché)
- **Locations** : édition, suppression, changement de statut et validation de paiement mieux bornés dans l'interface pour éviter les actions non autorisées
- **Connexion membre** : enrichissement du profil courant avec le provider d'authentification et meilleure synchronisation des informations de connexion
- **Calendrier** : pré-calcul des locations par jour et partage d'un index des membres pour alléger le rendu de la vue mensuelle
- **Formulaires et navigation** : simplification structurelle de l'application avec extraction des sections lourdes dans des composants dédiés pour améliorer la lisibilité et la maintenance
- **Compte utilisateur** : suppression des rechargements redondants d'identité membre dans le menu et la carte profil, en s'appuyant sur le membre courant déjà chargé par l'application

### Technique

- **Permissions client** : centralisation des droits de location dans `services/permissions.ts` avec de nouveaux helpers de périmètre et d'actions (`getRentalActionPermissions`, `canCreateInlineSubMember`)
- **Locations** : `useRentalModals.ts` renforcé pour appliquer les permissions côté UI avec refus explicites et messages utilisateur cohérents
- **Auth** : ajout de `services/authProvider.ts`, de `fetchCurrentMember` dans `api.ts` et mapping de `auth_provider` dans les types et mappers
- **Base de données** : durcissement de `schema.sql` avec nouvelles fonctions SQL métier et politiques RLS pour sécuriser les membres et locations côté serveur
- **Refactor location** : extraction de blocs dédiés dans `RentalForm` (`RentalPricingSection`, `RentalPostStaySection`, `RentalSubMemberFields`, `rentalFormUtils`) et mutualisation des modales via `RentalDialogs`
- **Refactor UI** : extraction de `LoginScreen`, `LoadingScreen`, `AppShellLayout`, `AppViewRouter` et des sous-sections de `UserInfoCard` pour réduire la taille de `App.tsx` et des composants d'interface utilisateur
- **Utilitaires** : ajout de helpers de calendrier (`buildRentalsByDay`, `getDayKey`) et centralisation de la constante de calcul automatique du tarif dans `rentalUtils.ts`

## [0.3.33] - 2026-04-06

### Ajout

- **Page publique** : mise en forme du texte — barre d'outils avec boutons Gras, Italique, Titre et Liste dans les zones de texte de l'éditeur
- **Page publique** : rendu markdown côté visiteur — titres de section, gras, italique et listes à puces affichés proprement
- **Page publique** : note d'aide contextuelle dans l'éditeur expliquant les caractères de mise en forme avant chaque zone de texte

### Améliorations

- **Page publique** : droit d'édition étendu à tous les propriétaires (plus seulement les propriétaires éditeurs)
- **Base de données** : policies RLS `public_page` et `public_page_images` mises à jour pour autoriser tous les rôles `owner` (et non plus `owner + is_editor`)

### Technique

- Nouveau composant `RichTextArea` — textarea avec toolbar de formatage (toggle gras/italique/titre/liste, gestion de la sélection et des positions curseur)
- Nouveau composant `MarkdownContent` — rendu de markdown léger sans dépendance externe (groupement en blocs `heading` / `list` / `paragraph` / `blank`)

---

## [0.3.32] - 2026-04-05

### Ajout

- **Page publique** : nouvelle page de présentation accessible sans connexion, partageable via l'URL `/presentation`
- **Page publique** : affiche titre, sous-titre, photos et informations pratiques
- **Page publique** : les propriétaires éditeurs et admins peuvent modifier le contenu (texte + photos) directement depuis la page
- **Page publique** : upload et suppression d'images stockées dans Supabase Storage (bucket `public-page-images`)
- **Page publique** : bouton `Partager` ajouté avec partage natif sur mobile et copie du lien en fallback
- **Page publique** : les photos peuvent être ouvertes en grand dans une visionneuse dédiée
- **Application authentifiée** : ajout d'un accès direct vers la page de présentation depuis la navigation desktop et mobile
- **Infrastructure** : ajout de `vercel.json` pour le routage SPA (`/presentation` → `index.html`)
- **Base de données** : nouvelles tables `public_page` (singleton) et `public_page_images` avec RLS public en lecture, écriture réservée aux éditeurs

### Améliorations

- **Page publique** : en-tête mobile réorganisé pour mieux séparer le titre et les actions
- **Navigation** : ton et wording du lien vers la page de présentation adoucis pour un rendu plus familial

### Technique

- Nouveaux types `PublicPageContent`, `PublicPageImage`, `PublicPageData` dans `types.ts`
- Nouveaux types DB `DbPublicPage`, `DbPublicPageImage` dans `dbTypes.ts`
- Nouveaux mappers `mapPublicPageFromDb`, `mapPublicPageImageFromDb` dans `apiMappers.ts`
- Nouvelles fonctions API : `fetchPublicPage` (api.ts), `updatePublicPageContent`, `uploadPublicPageImage`, `deletePublicPageImage` (apiCrud.ts)
- Nouveaux composants : `PublicPage`, `PublicPageView`, `PublicPageEditor`, `PublicPageImageGrid`, `Lightbox`

---

## [0.3.31] - 2026-04-05

### Ajout

- **Suivi du paiement** : les locations terminées affichent un indicateur de paiement visible par tous ("Non payé" en ambre / "Payé" en vert)
- **Suivi du paiement** : les validateurs (propriétaire éditeur et admin) peuvent basculer le statut de paiement d'un clic, sur la carte ou dans la vue détail
- **Paiement** : notification push envoyée à tous les propriétaires (et au sous-membre si applicable) lors du basculement du statut de paiement
- **Paiement** : une note horodatée (ex : "Payé le 05/04/2026") est automatiquement ajoutée dans le champ notes à la validation du paiement
- **Locations** : filtre "Payé / Non payé" ajouté dans la barre de filtres de la vue Locations
- **Dashboard** : bandeau d'alerte ambre cliquable affichant le nombre et le montant total des locations terminées en attente de paiement (masqué si tout est réglé)
- **Dashboard** : clic sur le bandeau ouvre la vue Locations avec le filtre "Non payé" pré-sélectionné

### Corrections

- **Paiement** : libellé du bouton "Non payé" remplacé par "Marquer comme payé" pour les validateurs (texte d'action plus explicite)
- **Permissions** : correction d'une erreur de syntaxe dans `permissions.ts` (commentaire inline mal placé après un `};`)

### Technique

- **DB** : ajout de la colonne `is_paid boolean NOT NULL DEFAULT false` sur la table `rentals` (migration SQL + index `rentals_is_paid_idx`)
- **Permissions** : nouvelle permission `togglePayment` réservée aux admins et aux owners éditeurs
- **Notifications** : nouveau type `rental_paid` ajouté à `NotificationType`, au check constraint `user_notifications_type_check` et à la Edge Function `send-push`
- **Notifications** : type `app_updated` ajouté rétroactivement pour être en phase avec la production
- **Notifications** : fonction `notifyPaymentToggled` ajoutée dans `rentalNotifications.ts`
- **Messages** : messages push `paidForOwner`, `paidForSubMember`, `paidForOwners` ajoutés dans `messageCatalog.ts`
- **Types** : `isPaid` ajouté à l'interface `Rental` ; `RentalPaymentFilter` ajouté dans `types.ts` ; props `canTogglePayment` / `onTogglePayment` sur `RentalCardProps`, `RentalListProps`, `RentalDetailProps` ; `initialPaymentFilter` dans `RentalsPageProps` ; `onPaymentCardClick` dans `DashboardStatsProps` et `DashboardPageProps`
- **Hook** : ajout de `handleTogglePayment` dans `useRentalModals`

## [0.3.30] - 2026-04-02

### Améliorations

- **Locations** : le champ "Tarif location" accepte explicitement la valeur `0` sans gêner la saisie d'un nouveau montant
- **Locations** : les écarts entre dates prévues et dates réelles sont maintenant détaillés dans le formulaire et dans la vue détail (jours, heures, minutes)
- **Carte location** : ajout d'un résumé compact des écarts de dates réelles directement dans la carte

### Technique

- **Locations** : séparation de la valeur affichée et de la valeur enregistrée pour améliorer l'édition du tarif dans `RentalForm`
- **Utilitaires** : ajout de helpers partagés dans `rentalUtils.ts` pour générer les libellés détaillés et compacts des écarts de dates réelles

## [0.3.29] - 2026-04-02

### Améliorations

- **Avatars** : harmonisation de l'affichage dans les cartes membres, locations, détails, badges calendrier et zones utilisateur
- **Avatars** : quand aucune photo n'est disponible, l'interface affiche désormais des initiales cohérentes au lieu d'icônes génériques
- **Locations** : pour une sous-location sans avatar du membre, le fallback affiche bien les initiales du membre sans réutiliser l'avatar du propriétaire

### Technique

- **UI** : extraction d'un composant partagé `Avatar` pour centraliser le rendu image/fallback et la priorité `member` / `subMember` / `owner`
- **Typage** : ajout des types `AvatarProps`, `AvatarSize` et extension de `AvatarInitialSource` avec l'option `all` pour afficher deux initiales (`G B`)

## [0.3.28] - 2026-04-02

### Améliorations

- **Dashboard** : les cartes de statut globales sont maintenant cliquables et ouvrent la page des locations avec le filtre de statut correspondant
- **Dashboard** : les statuts dans les cartes par propriétaire sont aussi cliquables et appliquent à la fois le filtre de statut et le filtre propriétaire
- **Locations** : les filtres transmis depuis le dashboard sont repris automatiquement à l'ouverture de la page pour faciliter la navigation entre synthèse et détail
- **Notifications** : la carte utilisateur affiche désormais le nombre de notifications visibles par rapport au total (ex. `8/12`)
- **Notifications** : ajout d'une action de suppression en lot limitée aux notifications déjà lues et visibles dans la carte, avec confirmation préalable

### Technique

- **Navigation interne** : centralisation dans l'application de l'état des filtres de locations pour permettre l'ouverture contextualisée depuis le dashboard
- **Typage partagé** : ajout de types dédiés pour les props du dashboard et de la page locations (`DashboardPageProps`, `RentalsPageProps`, `RentalStatusFilter`)
- **Notifications** : enrichissement du hook `useUserNotifications` avec le comptage total des notifications et une suppression ciblée par liste d'identifiants
- **Messages UI** : extension du catalogue `messageCatalog.ts` pour couvrir les toasts de suppression groupée des notifications

## [0.3.27] - 2026-03-11

### Améliorations

- **Calendrier** : ajout des numéros de semaine (vue desktop et mobile)
- **Notifications** : affichage conditionnel du bouton d'activation
  (sidebar tant que non activé, puis UserInfoCard à côté de Déconnexion une fois activé)
- **UserInfoCard** : équilibrage horizontal de l'en-tête (version centrée, actions alignées)
- **Version app** : `vX.Y.Z` devient un bouton ouvrant la modal des nouveautés avec historique

### Technique

- Préparation de release et harmonisation des types partagés (`Props`) dans l'application
- **Nouveautés** : ajout d'un parseur complet des versions (`parseAllVersionsFromRaw`, `parseWhatsNewAllVersions`)

---

## [0.3.26] - 2026-03-10

### Améliorations

- **Dashboard** : cartes par propriétaire visibles par tous les rôles (plus de restriction)
- **Locations** : tarifs, coût électrique, total et section "Infos post-location" visibles par tous les rôles
- **Carte location** : les notes sont maintenant affichées directement dans la carte

### Corrections

- **Notifications push** : `previousStatus` transmis à `updateRental` pour éviter les fausses notifications de changement de statut

---

## [0.3.25] - 2026-03-10

### Améliorations

- **Locations** : correction du recalcul automatique du tarif dans le formulaire
  lors des changements de dates (et dates réelles en clôture)
- **Notifications** : diffusion étendue à tous les propriétaires observateurs,
  avec messages différenciés pour propriétaire principal, membre,
  propriétaires observateurs et validateurs

### Technique

- **Refactor notifications** : séparation des responsabilités de
  `src/services/rentalNotifications.ts` vers :
  `src/services/rentalMessageBuilder.ts`,
  `src/services/rentalActorsService.ts`,
  `src/services/pushService.ts`,
  `src/utils/notificationUtils.ts`,
  `src/utils/rentalUtils.ts`
- **Typage** : suppression des éléments non utilisés liés à `rental_reminder`
  (`src/types.ts`, `supabase/functions/send-push/index.ts`)
- **Documentation** : ajout de JSDoc sur les services et utilitaires de notifications

---

## [0.3.24] - 2026-03-01

### Améliorations

- **Modal "Nouveautés"** : affiche désormais toutes les versions non vues depuis la dernière ouverture
  — si l'utilisateur n'a pas ouvert l'app depuis plusieurs mises à jour, toutes les entrées sont empilées dans une seule modal
- **Modal "Nouveautés"** : en-tête de version (`vX.Y.Z · date`) affiché pour chaque bloc quand plusieurs versions sont présentes
- **Dashboard** : menu accessible à tous les rôles (suppression de la restriction `requiredRoles`)

### Technique

- `src/services/changelogParser.ts` — ajout de `parseVersionsAfterFromRaw(raw, lastSeenVersion)` :
  extrait toutes les versions plus récentes que la dernière vue ; première visite → uniquement la plus récente
- `src/services/whatsNewParser.ts` — ajout de `parseWhatsNewVersionsAfter(lastSeenVersion)`
- `src/hooks/useWhatsNew.ts` — retourne `entries: ParsedChangelog[]` au lieu de `entry`
- `src/components/ui/WhatsNewModal.tsx` — acceptance de `entries[]`, rendu conditionnel mono/multi-versions

---

## [0.3.23] - 2026-03-01

### Améliorations

- **Dashboard** : section "Par propriétaire" désormais accessible aux `sub_member`
  — affiche uniquement la carte de leur owner parent
- **Dashboard** : section "Par propriétaire" filtrée selon le rôle :
  admin / owner éditeur → toutes les cartes ;
  owner non-éditeur → sa carte uniquement ;
  sub_member → carte de son owner parent uniquement
- **Dashboard** : grille en `grid-cols-1` pour owner non-éditeur et sub_member
  (une seule carte à afficher)
- **Locations** : filtre propriétaire pré-sélectionné selon le rôle au chargement :
  owner → sa propre fiche ; sub_member → owner parent ; admin → tous

---

## [0.3.22] - 2026-03-01

### Ajouts

- **Modal "Nouveautés"** : affichée automatiquement une seule fois par version après connexion
  — contenu extrait dynamiquement depuis `CHANGELOG.md` via `changelogParser.ts`
- **Permissions** : nouveau prop `canEditStatus` sur `RentalDetail` pour séparer
  la permission d'édition des champs de la permission de modification du statut
  (statut réservé aux admins et owners éditeurs)

### Technique

- `src/services/changelogParser.ts` — parser `CHANGELOG.md?raw` : extraction d'une version,
  sous-sections et items ; rendus markdown inline (`**gras**` → `<strong>`) sans dépendance externe
- `src/hooks/useWhatsNew.ts` — comparaison `package.json version` vs `localStorage`,
  exposé `shouldShow`, `entry`, `dismiss`
- `src/components/ui/WhatsNewModal.tsx` — modal utilisant le composant `Modal` existant

---

## [0.3.21] - 2026-02-28

### Améliorations

- **Durées** : remplacement de "jour/j/jours" par "nuit/n/nuits" dans toute l'interface
  (composants, notifications, KPI, tooltips)

### Technique

- **Permissions** : restriction des droits `sub_member` — accès limité aux locations
  où ils sont explicitement membre (suppression de l'accès implicite propriétaire)
- **Permissions** : maintien du droit d'édition sur leurs propres locations
  dans les listes, pages et formulaires

## [0.3.20] - 2026-02-28

### Améliorations

- **Logo** : remplacement des icônes SVG par `/icon-192.png` dans le header desktop et mobile
- **Membres** : centralisation des rôles dans `services/memberStatus.ts` (labels, badges,
  couleurs) et utilisation dans MemberCard, MemberForm et UserInfoCard
- **Membres** : rôle par défaut changé en `sub_member` à la création
- **Dashboard** : tri des cartes propriétaire par date du prochain séjour
- **Dashboard** : ajustements de mise en page (grille, espacement des KPI et tuiles de statut)
- **Filtres** : harmonisation des labels membres et locations
  (Tous profils, Tous rôles, Famille & Amis, Tous statuts, Tous propriétaires)

### Technique

- Ajout de `services/memberStatus.ts` — source de vérité pour les rôles membres
- Exposition de `nextRentalTimestamp` dans `computeRentalStats` pour le tri par date
- Suppression des assets SVG inutilisés

## [0.3.19] - 2026-02-27

### Améliorations

- **Notifications** : amélioration du bouton de la cloche — transition de couleur au survol
  et animation fluide de l'icône
- **UserInfoCard** : simplification de l'en-tête, version affichée uniquement si disponible
  (format `v1.0.0`), bouton de déconnexion avec label et style mis à jour
- **UserMenu** : ajustement du positionnement du dropdown en mode compact

## [0.3.18] - 2026-02-27

### Améliorations

- **Header / Mobile** : ajout du bouton de notifications (cloche) à côté du menu utilisateur
  dans la barre latérale et la navigation mobile
- **Header / Mobile** : nouveau style compact arrondi (fond gris) pour le groupe
  notifications + menu utilisateur
- **UserMenu** : suppression du label "Connecté", réduction du padding et des espacements
  pour un rendu plus compact

## [0.3.17] - 2026-02-27

### Améliorations

- **Calendrier** : refonte de la navigation (disposition des boutons précédent/suivant/aujourd'hui),
  mise en évidence du jour courant, masquage du bouton "Nouvelle location" sur mobile
- **Dashboard** : resserrement des tuiles de statut avec affichage du nombre et des jours,
  compactage des cartes propriétaire et KPI
- **MemberCard** : refonte complète de la mise en page (en-tête, badges, email, adresse,
  propriétaire, dernière connexion), actions déplacées en pied de carte,
  ajout du bouton de réinitialisation de mot de passe
- **RentalCard** : refactorisation de la mise en page (avatars, badge de statut, lignes
  date/durée/infos), réorganisation de l'affichage tarif/électricité/total
- **Pages** : réduction des espacements verticaux sur Dashboard, Calendar, Members et Rentals

### Technique

- `App.tsx` : ajustement du padding du conteneur principal
- Améliorations purement présentationnelles — aucun changement de comportement

## [0.3.16] - 2026-02-27

### Améliorations

- **Terminologie** : renommage de "Éditeur" en "Validateur" dans toute l'interface
  (MemberCard, MemberForm, UserInfoCard, MembersPage, README, CHANGELOG et instructions Copilot)
- **Membres** : mise à jour des labels du filtre (Tous / Validateur / Demandeur)
- **Calendrier** : ajout d'une boîte de confirmation à la suppression d'une location
  avec aperçu des dates formatées et gestion de l'état de chargement

## [0.3.15] - 2026-02-27

### Améliorations

- **RentalBadge** : calcul de la durée du séjour et amélioration du tooltip
  (suppression des labels redondants, ajout d'un indicateur hors période)

### Technique

- Ajout d'un fichier `.prettierrc` et application d'un formatage cohérent
  sur l'ensemble du code (expressions et JSX condensés, imports nettoyés)
- Nettoyage de `eslint.config.js` et des chaînes de promesses du service worker
- Simplifications mineures de l'interface dans Calendar, Auth, Dashboard,
  ErrorBoundary et App

## [0.3.14] - 2026-02-27

### Améliorations

- **Dashboard** : refactorisation majeure des statistiques — séparation en trois fonctions
  (`computeRentalStats`, `computeStats`, `computeOwnerStats`) pour éviter la duplication
  de code entre les stats globales et par propriétaire
- **Dashboard** : amélioration des calculs (revenus, électricité, taux d'occupation, prochain séjour)
- **Dashboard** : simplification de l'affichage des KPI cards et des styles de statut

### Technique

- **Notifications** : ajout de `VITE_DISABLE_PUSH_IN_DEV` pour désactiver les notifications
  push en développement local et éviter les envois intempestifs
- **Statuts** : ajout de `RENTAL_STATUS_BG_COLOR_MAP` et normalisation des couleurs,
  labels et ordre d'affichage des statuts
- Suppression des imports inutilisés et petits ajustements d'interface

## [0.3.13] — 2026-02-26

### Changed

- **PWA / Installation** : affichage du bouton d'installation plus permissif — le bouton est désormais visible tant que l'application n'est pas déjà installée (mode standalone). Amélioration de la détection iOS et gestion d'un guide d'installation pour iPhone/iPad.

### Key files touched

- `src/hooks/usePWAInstall.ts` — meilleure détection iOS / standalone et exposition de `canInstall` / `isIOS` / `hasNativePrompt`
- `src/App.tsx` — le bouton d'installation est affiché de manière plus fiable et affiche un guide iOS si nécessaire

## [0.3.12] — 2026-02-26

### Added

- **Filtres réutilisables** : nouveau composant `FilterBar` permettant de composer des filtres `select` et un bouton de réinitialisation.
- **Intégration** : filtres ajoutés sur la liste des membres (`MembersPage`) et la liste des locations (`RentalsPage`) (statut + propriétaire).

### Changed

- **Locations** : utilisation centralisée de `RENTAL_STATUS_LIST` pour générer les options de filtre et garantir l'unicité des libellés.

### Key files touched

- `src/components/ui/FilterBar.tsx`
- `src/pages/MembersPage.tsx`
- `src/pages/RentalsPage.tsx`

## [0.3.11] — 2026-02-26

### Fixed

- **Membres — autorisation utilisateur (toggle)** :
  - Correction d'une erreur HTTP `400` lors de l'activation de `Accès autorisé à l'application`.
  - Cause : la contrainte SQL `members_allow_requires_profile_chk` rejetait certains updates qui n'envoyaient que `is_allowed`.
  - Correctif : le flux d'autorisation envoie désormais aussi `label`, `first_name` et `last_name` (trimés) quand l'accès est accordé.
  - Renforcement des garde-fous côté formulaire/page pour bloquer l'autorisation si le profil requis est incomplet.

### Key files touched

- `src/pages/MembersPage.tsx`
- `src/components/members/MemberForm.tsx`

## [0.3.10] — 2026-02-26

### Changed

- **Synchronisation email Auth ↔ membres** :
  - Renforcement de `useAuthorization` pour lier un membre à `auth.users.id` via `auth_user_id`.
  - Recherche prioritaire par `auth_user_id`, fallback par email, puis synchronisation de l'email/avatar.
  - Objectif : éviter la création de doublons `members` lors d'un changement d'email Supabase Auth.

- **Schéma SQL consolidé** :
  - Le schéma `from scratch` intègre explicitement `members.auth_user_id` + index unique partiel.
  - Documentation SQL "base existante" mise à jour en bas de `schema.sql`.

### Removed

- Suppression du fichier de migration dédié à `auth_user_id` pour conserver une source unique de vérité dans `supabase/schema.sql`.

### Key files touched

- `src/hooks/useAuthorization.ts`
- `supabase/schema.sql`
- `CHANGELOG.md`

## [0.3.9] — 2026-02-26

### Added

- **User Card — gestion du compte** :
  - Affichage du rôle du membre dans `UserInfoCard` (`Admin`, `Propriétaire`, `Membre`) avec indicateur `Validateur` pour les owners éditeurs.
  - Actions compte pour les comptes email/password : changement d’email (modale) + envoi de lien de réinitialisation mot de passe.
  - Suppression d’une notification depuis la modale de détail (`Supprimer`) avec état `loading`.

- **Dashboard — KPIs propriétaires enrichies** :
  - Nouvelle KPI `Sous location` par propriétaire (nombre de locations avec `subMemberId`).
  - Nouveau mode `compact` dans `KpiCard`, appliqué aux cartes KPI propriétaires.

### Changed

- **User Card / Notifications** :
  - Pour les comptes Google OAuth, les liens de changement d’email/mot de passe sont masqués.
  - Ajout de toasts succès/erreur lors de la suppression d’une notification.
  - La suppression ne ferme plus la modale en faux-positif : fermeture uniquement si suppression DB réussie.

- **Demandes de location — création de membre** :
  - Les owners (y compris non éditeurs) peuvent créer un membre inline depuis `RentalForm` lors d’une demande de location.
  - Les `sub_member` conservent la restriction (pas de création inline).
  - Simplification du mini-formulaire : suppression du `Select` de rôle (rôle forcé à `sub_member`).
  - Ajout de toasts succès/erreur lors de la création inline de membre (pages location et calendrier).

- **Calendrier mobile** :
  - Le badge affiche désormais `Membre (Owner)` quand un membre est renseigné, au lieu d’afficher uniquement l’owner.

- **Dashboard — lisibilité et densité** :
  - Le bloc global des statuts est passé en mini-cartes compactes sur une ligne, alignées visuellement avec le détail par propriétaire.
  - Ajout d’un fond contrasté sur le bloc “Par statut”.

### Security

- **RLS notifications utilisateur** :
  - Ajout de la policy `Users delete own notifications` sur `public.user_notifications`.

### Key files touched

- `src/components/ui/UserInfoCard.tsx`
- `src/hooks/useUserNotifications.ts`
- `src/services/messageCatalog.ts`
- `src/components/rentals/RentalForm.tsx`
- `src/pages/RentalsPage.tsx`
- `src/pages/CalendarPage.tsx`
- `src/components/calendar/CalendarView.tsx`
- `src/components/calendar/RentalBadge.tsx`
- `src/components/dashboard/DashboardStats.tsx`
- `src/components/dashboard/KpiCard.tsx`
- `supabase/schema.sql`

## [0.3.8] — 2026-02-26

### Added

- **Catalogue central des messages** :
  - Nouveau fichier `src/services/messageCatalog.ts` pour centraliser les textes **toasts** et **notifications push**.
  - Réutilisation dans les hooks/pages/services pour éviter les divergences de wording.

- **Confirmation destructive réutilisable** :
  - Nouveau composant `ConfirmDialog` basé sur `Modal` + `Button`.
  - Utilisé pour la suppression de membres et de locations.

### Changed

- **Suppression sans `window.confirm`** :
  - `window.confirm` retiré des flux membres/locations.
  - Confirmation via modale dédiée + état `loading` pour bloquer les doubles clics.

- **Toasts harmonisés** :
  - Textes homogénéisés (style, ton, ponctuation).
  - Alignement avec les messages push.

- **Statuts centralisés** :
  - Labels/listes/couleurs/variants centralisés dans `services/rentalStatus.ts`.
  - Réutilisation dans dashboard, cards et toasts de statut.

- **Notifications push métier enrichies** :
  - `notifyNewRental` cible explicitement : membres `is_editor = true` + owner de la demande + membre (si applicable).
  - Messages personnalisés selon destinataire (owner vs membre), avec nom du membre pour l’owner.
  - Personnalisation étendue à `rental_created`, changements de statut, `rental_completed`, `rental_deleted`.
  - Récapitulatif de fin de séjour enrichi : durée, nombre de personnes, coût élec par jour (`X €/j`), total.

- **Synchronisation temps réel de l'app** :
  - À la réception d’un push, le Service Worker émet `user-notifications-updated` vers les onglets.
  - `useUserNotifications` rafraîchit le centre de notifications.
  - `App.tsx` rafraîchit aussi les données métiers (`members` / `rentals`) sans rechargement manuel.

- **Logs et bootstrap frontend** :
  - Nettoyage des logs console bruyants.
  - Enregistrement du Service Worker déplacé de `index.html` vers `main.tsx`.
  - `ErrorBoundary` passe par le logger central.

### Security

- **Edge Function `send-push` durcie** :
  - Vérification explicite du caller (Bearer token + membre `is_allowed = true`).
  - Méthodes HTTP strictes (`POST`/`OPTIONS`) avec codes d’erreur cohérents.
  - Logs structurés (`received`, `completed`, `delivery_failed`, `unhandled`).
  - Cache par requête de `auth.admin.listUsers()` pour réduire les scans répétés.
  - Diagnostic `unresolvedMemberEmails` renvoyé en réponse pour tracer les emails membres non mappés à `auth.users`.

### Key files touched

- `src/services/messageCatalog.ts`
- `src/services/rentalStatus.ts`
- `src/services/rentalNotifications.ts`
- `src/hooks/useRentalModals.ts`
- `src/hooks/useUserNotifications.ts`
- `src/pages/MembersPage.tsx`
- `src/pages/RentalsPage.tsx`
- `src/components/ui/ConfirmDialog.tsx`
- `src/components/ui/UserMenu.tsx`
- `src/components/ui/UserInfoCard.tsx`
- `src/App.tsx`
- `src/main.tsx`
- `index.html`
- `src/components/ErrorBoundary.tsx`
- `supabase/functions/send-push/index.ts`
- `.github/copilot-instructions.md`

## [0.3.7] — 2026-02-26

### Changed

- **User Card / User Menu — ajustements UX** :
  - La version de l'application est déplacée depuis la sidebar vers la `UserInfoCard`, sur la ligne d'actions (toggle notifications + déconnexion).
  - Le texte de version est centré horizontalement dans la ligne du haut de la carte.
  - Le nom secondaire (nom/prénom) dans l'identité utilisateur n'est plus affiché en gras.

- **Détail de location — statut `Terminé`** :
  - Le statut `Terminé` n'est plus sélectionnable dans `RentalDetail`.
  - Si la location est déjà terminée, le statut reste affiché en badge non éditable.
  - Ajout d'un message d'aide sous le statut avec lien vers **"Modifier la location"** pour indiquer où effectuer le passage en `Terminé`.

- **Notifications — comportement des URLs** :
  - Suppression des `url` dans les notifications métier de location pour éviter les redirections non pertinentes vers la home.
  - Conséquence UI : le bouton **"Ouvrir"** n'apparaît plus pour ces notifications dans la modal de lecture.

### Key files touched

- `src/App.tsx`
- `src/components/ui/UserMenu.tsx`
- `src/components/ui/UserInfoCard.tsx`
- `src/components/rentals/RentalDetail.tsx`
- `src/services/rentalNotifications.ts`

## [0.3.6] — 2026-02-26

### Added

- **Notification Center dans la User Card** :
  - Affichage des dernières notifications reçues (liste récente), état lu/non lu, compteur de non lues.
  - Action **"Tout marquer lu"**.
  - Ouverture d'une notification en **modal de lecture détaillée** (titre, date, message complet).
  - Bouton **"Ouvrir"** dans la modal quand une URL cible est disponible.
- **Badge non lues sur le User Menu** :
  - Indicateur du nombre de notifications non lues sur l'avatar (desktop + mobile compact).
  - Limite d'affichage `99+`.
- **Nouveau hook `useUserNotifications`** :
  - Chargement des notifications utilisateur depuis Supabase.
  - Marquage unitaire en lu.
  - Marquage global en lu.

### Changed

- **`UserInfoCard` refondue en mode compact + notification center** :
  - Actions notifications/déconnexion compactes en haut à droite.
  - Affichage identité optimisé (libellé prioritaire, nom/prénom en secondaire).
  - Simplification de la carte : suppression des informations de compte non essentielles.
- **`UserMenu` amélioré** :
  - Affichage du nom basé sur le membre lié à l'email (libellé prioritaire, nom secondaire).
  - Intégration du badge de notifications non lues.
- **Edge Function `send-push`** :
  - Persistance de chaque notification envoyée par destinataire dans une table dédiée (`user_notifications`) avant envoi Web Push.

### Database / Schema

- **Nouvelle table `user_notifications`** dans `supabase/schema.sql` :
  - Colonnes : `user_id`, `type`, `title`, `body`, `url`, `is_read`, `created_at`.
  - Index : `user_id`, `(user_id, created_at desc)`, `(user_id, is_read)`.
  - RLS activée + policies :
    - `Users read own notifications`
    - `Users update own notifications`
- Conservation de la table `push_subscriptions` pour la gestion technique des endpoints push.

### Security

- Séparation claire des responsabilités de données :
  - `push_subscriptions` = abonnements techniques navigateur.
  - `user_notifications` = historique métier des notifications utilisateur.
- RLS sur `user_notifications` restreint la lecture et la mise à jour au propriétaire (`auth.uid() = user_id`).

### Key files touched

- `src/components/ui/UserInfoCard.tsx`
- `src/components/ui/UserMenu.tsx`
- `src/hooks/useUserNotifications.ts`
- `src/types.ts`
- `src/services/dbTypes.ts`
- `src/services/apiMappers.ts`
- `supabase/functions/send-push/index.ts`
- `supabase/schema.sql`

## [0.3.5] — 2026-02-26

### Added

- **Notifications Push PWA (Web Push + VAPID)** :
  - Ajout des types `NotificationType`, `NotificationPayload` et `PushSubscriptionRecord` dans `types.ts`.
  - Nouveau service `pushNotifications.ts` : demande de permission, souscription/désouscription navigateur, persistance Supabase, vérification d'abonnement.
  - Nouveau hook `usePushNotifications` pour exposer l'état (support, permission, loading, erreurs) et les actions `subscribe` / `unsubscribe`.
  - Nouveau composant UI `NotificationToggle` (Bell / BellOff) intégré à l'interface utilisateur.
- **Edge Function Supabase `send-push`** :
  - Réception d'un payload de notification + ciblage par `userId` / `userIds` / `topic`.
  - Envoi via Web Push API avec clés VAPID stockées en secrets Supabase.
  - Purge automatique des subscriptions expirées (erreurs HTTP `404` / `410`).
- **Service Worker enrichi** :
  - Gestion des événements `push` avec affichage natif (`showNotification`) et fallback de payload.
  - Gestion `notificationclick` pour focus/ouverture de l'application et navigation vers l'URL cible.

### Changed

- `App.tsx` : intégration du contrôle d'activation/désactivation des notifications dans les zones utilisateur (desktop + mobile).
- `.env.example` : ajout de `VITE_VAPID_PUBLIC_KEY`.
- `apiMappers.ts` et `dbTypes.ts` : ajout des mappings/types DB pour `push_subscriptions`.

### Database / Schema

- `supabase/schema.sql` mis à jour avec la table `push_subscriptions` :
  - colonnes `user_id`, `endpoint` (unique), `p256dh`, `auth`, `created_at`
  - activation RLS
  - policy `Users manage own subscriptions` (gestion limitée à ses propres subscriptions)

### Security

- Clé VAPID privée **non exposée au frontend** ; usage uniquement côté Supabase Edge Function via secrets.
- Vérifications de support navigateur avant toute action push (`Notification`, `serviceWorker`, `PushManager`).
- Gestion explicite du cas iOS Safari hors PWA installée (message de fallback utilisateur).

### Key files touched

- `src/types.ts`
- `src/services/dbTypes.ts`
- `src/services/apiMappers.ts`
- `src/services/pushNotifications.ts`
- `src/hooks/usePushNotifications.ts`
- `src/components/ui/NotificationToggle.tsx`
- `public/sw.js`
- `supabase/functions/send-push/index.ts`
- `supabase/schema.sql`
- `.env.example`

## [0.3.4] — 2026-02-25

### Added

- **Métriques de locations enrichies et agrégations par statut** :
  - Nouveau helper `getDaysForRental(rental)` pour calculer le nombre de jours réels en utilisant `actualStartDate`/`actualEndDate` si présents, sinon les dates prévues.
  - Calcul des statistiques **par statut de location** : nombre de locations, jours totaux, coût électrique total, moyennes par nuit et par location.
  - Dashboard affiche maintenant **cartes détaillées par statut** avec labels clairs et chiffres comparables.

- **Statistiques propriétaires enrichies** :
  - Chaque propriétaire affiche : nom, nombre de jours accumulés, coût électrique total.
  - **Sous-cartes par statut** pour chaque propriétaire : répartition des locations par statut (`pending`, `confirmed`, `rejected`, `completed`).
  - Statistiques d'électricité **par nuit** et **par location** pour chaque propriétaire.
  - Moyenne électrique précise basée sur les jours réels.

- **KPI Cards — refonte visuelle** :
  - Helper/hook pour ajuster le padding, les gaps et les tailles d'icônes pour une meilleure densité.
  - Typographie affinée : labels `text-[10px] uppercase`, valeurs `text-xl font-semibold`, trends `text-[10px]`.
  - Icône KPI agrandie légèrement (`w-8 h-8`) avec meilleur contraste.

### Changed

- `DashboardStats.tsx` : restructuration complète pour exposer les agrégations par statut et par propriétaire via des réductions/calculs sophistiqués.
- `KpiCard.tsx` : padding restauré à `sm`, gap vertical à `2`, typographie et icône ajustées pour clarité et hiérarchie.
- `services/` : ajout du helper `getDaysForRental` pour une source unique de vérité sur le calcul des jours réels.

---

## [0.3.3] — 2026-02-25

### Added

- **Visibilité du tarif par location (`isMemberRental`)** :
  - Le tarif d'une location est visible par un `sub_member` ou un `owner` non éditeur uniquement si la location le concerne directement (il est `ownerId` ou `subMemberId`, ou son propriétaire parent est `ownerId`).
  - Nouvelle fonction exportée `isMemberRental(member, rental)` dans `permissions.ts`.
  - Prop `canViewPrice` ajouté à `RentalDetail`, transmis depuis `RentalsPage`, `CalendarPage` et `DashboardPage`.

- **Validation des dates réelles à la clôture** :
  - Nouveaux champs `actualStartDate` et `actualEndDate` sur le type `Rental` (optionnels).
  - Visible et éditable dans `RentalForm` lorsque le statut est `"completed"`.
  - Valeurs par défaut : dates prévues (`startDate` / `endDate`).
  - Affichage de la durée réelle calculée dans le formulaire.
  - Avertissement ⚠️ si les dates réelles diffèrent des dates prévues.
  - `RentalDetail` : affiche "Début réel" et "Fin réelle" avec alerte si différentes.
  - `RentalCard` : dates prévues en barré + dates réelles en amber quand elles diffèrent.
  - Colonnes `actual_start_date`, `actual_end_date` ajoutées dans `supabase/schema.sql`.

- **Visuel calendrier — jours hors dates réelles** :
  - `RentalBadge` : nouveau prop `cellDate` pour comparer la date de la cellule aux dates réelles.
  - Pour les locations terminées, les cellules hors dates réelles affichent le badge en opacité 40 %, bordure pointillée et nom barré.
  - Raison calculée : `"arrived-late"` (cellule avant `actualStartDate`) ou `"left-early"` (cellule après `actualEndDate`).
  - `CalendarCell` et `CalendarView` (liste mobile) transmettent `cellDate` à `RentalBadge`.

- **Calcul dynamique du tarif** :
  - Constante `PRICE_PER_NIGHT_PER_PERSON = 5 €` dans `RentalForm`.
  - À la création : tarif auto-calculé `nuits × personnes × 5 €`.
  - Si les dates réelles diffèrent, le recalcul utilise `actualStartDate`/`actualEndDate`.
  - Bloc "💶 Recalcul sur dates réelles" avec bouton **"Appliquer ce tarif"** (masqué si tarif déjà à jour).
  - Hint sous le champ tarif : formule du calcul + bouton **"Réinitialiser"** pour déverrouiller l'auto-calcul.
  - État `isPriceLocked` : la saisie manuelle verrouille le recalcul automatique.

- **Champ `totalPrice` (total final)** :
  - Nouveau champ `totalPrice` sur le type `Rental` (optionnel) : total final = tarif + coût électrique.
  - Auto-calculé et modifiable dans le bloc "💰 Total final" en statut `"completed"`.
  - État `isTotalLocked` : saisie manuelle verrouille l'auto-calcul ; bouton **"Réinitialiser"** pour revenir au calcul auto.
  - `RentalDetail` : ligne "Total final" affichée dans le bloc post-location.
  - Colonne `total_price numeric(10,2)` ajoutée dans `supabase/schema.sql`.

### Changed

- `types.ts` : ajout de `actualStartDate?: string`, `actualEndDate?: string`, `totalPrice?: number` sur `Rental`.
- `dbTypes.ts` : ajout de `actual_start_date`, `actual_end_date`, `total_price` sur `DbRental`.
- `apiMappers.ts` : mapping complet des 3 nouveaux champs (`mapRentalFromDb` / `mapRentalToDb`).
- `supabase/schema.sql` : table `rentals` mise à jour avec les 3 nouvelles colonnes.

### Security

- Champ **tarif** (`price`) et **total** (`totalPrice`) : `disabled` pour les utilisateurs `isRestricted` (`sub_member` ou `owner` non éditeur).
- Boutons "Réinitialiser tarif", "Appliquer ce tarif" et "Réinitialiser total" masqués pour les utilisateurs restreints.

---

## [0.3.2] — 2026-02-25

### Added

- **Demandes de réservation pour propriétaires non éditeurs et membres** :
  - Le bouton "Nouvelle location" et les clics sur les cellules du calendrier sont désormais disponibles pour ces rôles.
  - Lors de la création : les champs "Propriétaire" et "Membre" sont préremplis et verrouillés selon le compte connecté.
  - Le statut est automatiquement défini à **"En attente"** et non modifiable — un message explicatif est affiché dans le formulaire.
- **Sécurisation Supabase (RLS)** : politiques fines sur la table `rentals` (intégrées dans `supabase/schema.sql`) :
  - `INSERT` : autorisé pour tous les rôles, avec forçage de `status='pending'`, `owner_id` et `sub_member_id` vérifié côté base de données pour les non-éditeurs.
  - `UPDATE` / `DELETE` : réservés aux admins et propriétaires éditeurs.
  - 4 fonctions `security definer` créées pour interroger le rôle du membre courant sans contourner le RLS.

### Changed

- `permissions.ts` :
  - `sub_member` : `createLocations`, `viewLocations`, `viewCalendarDetails` passent à `true`.
  - `owner` non éditeur : `createLocations` passe à `true`.
  - Nouveau champ `createWithAnyStatus: boolean` (true uniquement pour admin et owner éditeur).
- `RentalForm` : nouveau prop `currentMember` pour dériver le mode restreint.
- Label du bouton submit passe à **"Envoyer la demande"** lors d'une création depuis une page calendrier ou locations.
- `onCreateSubMember` désactivé pour les utilisateurs restreints.

---

## [0.3.1] — 2026-02-25

### Breaking Changes

- **Suppression complète du rôle `external`** : Le type de compte "Externe" n'existe plus dans l'application.
  - Migration automatique : tous les comptes `external` existants sont convertis en `sub_member`.
  - Fichier de migration : `supabase/migrations/20260225_remove_external_role.sql`

### Changed

- `MemberRole` ne contient plus que 3 valeurs : `"admin"`, `"owner"`, `"sub_member"`.
- Schema SQL : contrainte CHECK mise à jour pour retirer `external`.
- Tous les formulaires et composants mis à jour pour retirer les options "Externe".

### Removed

- Type de rôle `external` supprimé de tous les fichiers TypeScript et composants UI.

---

## [0.3.0] — 2026-02-25

### Added

- **Redirection conditionnelle vers site sécurisé** : Si l'application est hébergée sur un domaine gratuit (`.free.fr`), le bouton Google redirige vers le site Vercel sécurisé avec badge "Site securise →".

### Changed

- Correction de la dépendance ESLint dans `AppRoot` useEffect : ajout de `setError` dans le tableau de dépendances.

### Fixed

### Removed

---

## [0.2.9] — 2026-02-25

### Changed

- Affichage de la durée des séjours (`X jour(s)`) sur les vues locations : `RentalCard`, `RentalDetail` et `RentalForm`.
- Badge calendrier (`RentalBadge`) : durée visible directement sur le badge (en plus du tooltip détaillé au survol).

### Key files touched

- `src/components/rentals/RentalCard.tsx`
- `src/components/rentals/RentalDetail.tsx`
- `src/components/rentals/RentalForm.tsx`
- `src/components/calendar/RentalBadge.tsx`
- `CHANGELOG.md`

## [0.2.8] — 2026-02-25

### Added

- Colonne `members.last_login` (timestamptz) et migration associée (`supabase/migrations/20260225_add_last_login.sql`).
- Affichage de la "Dernière connexion" dans `MemberCard` et formatage local de la date.

### Changed

- Ajout de `Member.lastLogin`/`DbMember.last_login` dans les mappers (`mapMemberFromDb` / `mapMemberToDb`) pour propager la donnée.
- `AppRoot` écrit maintenant `members.last_login` après récupération de session et à chaque événement `SIGNED_IN`.
- Mise à jour `supabase/schema.sql` et `dbTypes.ts` pour exposer la colonne et documenter la migration.

### Key files touched

- `supabase/migrations/20260225_add_last_login.sql`
- `supabase/schema.sql`
- `src/types.ts`
- `src/services/dbTypes.ts`
- `src/services/apiMappers.ts`
- `src/components/members/MemberCard.tsx`
- `src/App.tsx`

## [0.2.7] — 2026-02-25

### Added

- **Numéro de version dynamique** affiché dans la Sidebar (bas de page), importé depuis `package.json` via `packageJson.version`.

### Changed

- **Layout Sidebar fixe** : le conteneur principal utilise `h-screen` avec `overflow-hidden`, la Sidebar utilise `overflow-y-auto` pour éviter qu'elle ne bouge lorsque le contenu principal (`main`) est long.
- Nettoyage JSX et formatage mineur dans `App.tsx` (rendu conditionnel compact, chaînes sur une seule ligne).

### Fixed

- Apostrophe échappée dans `MemberForm.tsx` pour respecter la règle ESLint `react/no-unescaped-entities` (`l'application` → `l&apos;application`).

### Key files touched

- `src/App.tsx`
- `package.json`
- `CHANGELOG.md`

## [0.2.6] — 2026-02-25

### Added

- **Gestion de l'autorisation des membres** : checkbox toggle pour activer/désactiver l'accès d'un membre à l'application directement depuis le formulaire d'édition.
- Visibilité conditionnelle du bouton "Créer et autoriser" (uniquement en mode création).

### Changed

- **UX autorisation** : transformation du bouton d'autorisation en checkbox toggle avec styling conditionnel (vert si autorisé, orange si non autorisé).
- Fonctionnalité d'autorisation déplacée de `MemberCard` vers `MemberForm` pour une meilleure cohérence UX.

### Key files touched

- `src/components/members/MemberForm.tsx`
- `src/components/members/MemberCard.tsx`
- `src/components/members/MemberList.tsx`
- `src/pages/MembersPage.tsx`

## [0.2.5] — 2026-02-25

### Added

- **Toggle de visibilité des mots de passe** : icônes œil (`Eye` / `EyeOff`) dans `LoginView` et `ResetPasswordView` pour afficher/masquer les mots de passe saisis.

### Changed

- Affichage du `Coût électrique` sur les cartes de location (`RentalCard`) et vue détail (`RentalDetail`) : **n'est affiché que si le statut est `Terminé` (`completed`)**.
- **Sécurité** : Les membres avec `role = "admin"` ne sont visibles que par d'autres administrateurs dans la liste des membres (`MembersPage`).

### Fixed

- **Lien de réinitialisation de mot de passe expiré** : `App.tsx` détecte maintenant les erreurs dans le hash URL (`#error=access_denied&error_code=otp_expired`) et affiche un message clair à l'utilisateur ("Le lien de réinitialisation a expiré. Demande un nouveau lien.").

### Key files touched

- `src/pages/MembersPage.tsx`
- `src/components/Auth/LoginView.tsx`
- `src/components/Auth/ResetPasswordView.tsx`
- `src/components/rentals/RentalCard.tsx`
- `src/components/rentals/RentalDetail.tsx`
- `src/App.tsx`

---

Notes:

- Toggle de visibilité des mots de passe améliore l'UX lors de la saisie.
- Les liens de réinitialisation Supabase expirent par défaut après 1h (configurable côté Dashboard Supabase).

## [0.2.4] — 2026-02-25

### Added

- Inline création de membre depuis le formulaire de location (mini-form / Combobox).
- Nouveau composant UI: `src/components/ui/Combobox.tsx`.
- KPI tableau de bord: coût électrique et cartes par propriétaire triées.

### Changed

- `Prix (€)` renommé en **Tarif location (€)** dans le formulaire et affichages.
- Types & DB mapping:
  - `email` rendu optionnel côté app (TypeScript) et nullable côté DB.
  - Ajout de `isEditor` (booléen non-optionnel) et suppression du champ `status` des membres.
  - Conversion du suivi électrique vers `electricityCost` (numeric).
- `apiMappers.ts` mis à jour pour envoyer explicitement `null` quand un champ est intentionnellement vidé (ex: `email`, `ownerId`, `sub_member_id`, `electricityCost`).

### Fixed

- Résolution du conflit 409 lors de la création de membre (éviter `email: ""` en envoyant `undefined` / `null`).
- Correction des erreurs 400 liées à l'omission/présence de clés — mappers ajustés pour envoyer `null` explicite quand nécessaire.
- Corrections de lint / hooks (ex: `App.tsx`, `UnauthorizedView.tsx`).

### Removed

- Suppression de migrations ad-hoc et fichiers de migration obsolètes.
- Suppression de `members.status` (champ DB) et du type `MemberStatus` côté app.

### Database / Schema

- Fichier mis à jour: `supabase/schema.sql`
  - `members.email` → `NULL` autorisé, index unique partiel `WHERE email IS NOT NULL`.
  - Ajout de `members.is_editor boolean NOT NULL DEFAULT false`.
  - Suppression de `members.status`.
  - Remplacement de `rentals.electricity_start` / `electricity_end` par `rentals.electricity_cost numeric`.

### Key files touched

- `src/components/rentals/RentalForm.tsx`
- `src/components/rentals/RentalCard.tsx`
- `src/components/rentals/RentalDetail.tsx`
- `src/components/ui/Combobox.tsx`
- `src/components/members/MemberForm.tsx`
- `src/components/members/MemberCard.tsx`
- `src/components/members/MemberList.tsx`
- `src/services/apiMappers.ts`
- `src/services/apiCrud.ts`
- `src/services/dbTypes.ts`
- `src/types.ts`
- `src/components/dashboard/DashboardStats.tsx`
- `supabase/schema.sql`

---

Notes:

- Les mappers garantissent désormais l'envoi explicite de `null` pour les champs vidés afin d'éviter les erreurs PostgREST.

## [0.2.3] - 2026-02-24

### Ajouté

- **Authentification**
  - Connexion via Google OAuth et email/mot de passe
  - Vue d'inscription (`SignUpView`) et réinitialisation de mot de passe (`ResetPasswordView`)
  - Gestion du flow `PASSWORD_RECOVERY` dans `App.tsx` avec redirection vers la vue de récupération

- **Autorisation & Rôles**
  - Service `permissions.ts` avec matrice de droits à 11 flags selon le rôle
  - Hook `usePermissions` pour accès aux permissions dans les composants
  - Navigation et actions conditionnées au rôle de `currentMember`
  - `currentMember` transmis aux pages `RentalsPage`, `CalendarPage`, `DashboardPage`

- **Membres — flag `isEditor`**
  - Champ `isEditor: boolean` (non optionnel, `false` par défaut) sur les owners
  - Badge "Validateur" dans `MemberCard` si `isEditor = true`
  - Case à cocher "Validateur" dans `MemberForm`, visible uniquement pour `role = owner`
  - Reset automatique de `isEditor` à `false` si le rôle passe de `owner` à autre chose (formulaire + mapper)

- **Création inline de membre depuis `RentalForm`**
  - Nouveau composant `Combobox.tsx` : champ recherche avec filtre + option "Créer «…»"
  - Mini-formulaire inline : prénom, nom, libellé, rôle (`external` / `sub_member`)
  - Rôle sélectionnable directement à la création (défaut : `external`)
  - Handlers `handleCreateSubMember` dans `RentalsPage` et `CalendarPage`

### Modifié

- **Membres**
  - `MemberStatus` (`family` / `friends` / `other`) entièrement supprimé (type, DB, mapper, formulaire, carte)
  - Email rendu optionnel dans `MemberForm` et dans la DB (`NOT NULL` levé)
  - Liste triée alphabétiquement par libellé dans `MemberList`
  - Bouton "Autoriser" retiré de `MemberCard` (accessible uniquement via la modal d'édition)
  - Préférence du membre pour l'affichage de l'avatar dans les cartes de location

- **Locations**
  - Section post-location (notes + coût électrique) conditionnelle : visible uniquement si `statut = Terminé`
  - Option "— Aucun —" dans le select membre pour permettre la désélection
  - Handlers de clic optionnels dans les composants calendrier et location

- **DB / Services**
  - Colonne `electricity_start` / `electricity_end` remplacée par `electricity_cost numeric` dans `rentals`
  - Colonne `status` supprimée de `members`
  - Colonne `is_editor boolean not null default false` ajoutée à `members`
  - Email nullable avec index unique partiel (`WHERE email IS NOT NULL`)
  - `mapMemberToDb` : utilise `'email' in member` pour envoyer `null` explicitement vs omettre le champ
  - `schema.sql` mis à jour pour refléter l'état courant ; fichiers de migration ad hoc supprimés

### Corrigé

- Erreur 409 lors de la création inline d'un membre : `email: ""` provoquait un conflit sur la contrainte `UNIQUE(email)` → remplacé par `email: undefined` → `NULL` en DB
- Erreur 400 sur l'INSERT membre : champ `email` absent du payload quand `undefined` → le mapper envoie désormais `null` explicitement
- `isEditor` non réinitialisé lors d'un changement de rôle via le formulaire ou le mapper → reset garanti à `false` si `role !== "owner"`

---

## [0.2.2] - 2026-02-24

### Ajouté

- **Responsive**
  - Navigation mobile avec header et barre d'onglets
  - Vue calendrier mobile en liste (jours cliquables)

### Modifie

- **Responsive**
  - KPI cards empilees sur mobile
  - En-tetes + boutons adaptes (full-width) sur mobile
  - Cartes locations et details adaptes aux petits ecrans
  - Formulaires membres/locations en grille 1 colonne sur mobile
  - Modals avec padding et actions adaptes aux petits ecrans

---

## [0.2.1] - 2026-02-24

### Ajouté

- **PWA**
  - Bouton d'installation conditionnel via `usePWAInstall` dans la sidebar
  - Captures d'ecran `wide` et mobile dans le manifest pour l'install UI enrichie
  - Ajout du champ `id` dans le manifest pour stabiliser l'identite de l'app

### Modifie

- **PWA**
  - Icônes PNG generees depuis `maison-de-plage.png` (192x192, 512x512)
  - Manifest aligne sur les assets PNG et screenshots
  - Favicon et apple-touch-icon mis a jour vers les PNG

---

## [0.2.0] - 2026-02-24

### Ajouté

- **Authentification & Autorisation**
  - Fusion de la table `authorized_users` dans `members` avec champ `is_allowed`
  - Auto-création de membres en attente lors de la première connexion Google
  - Interface admin pour autoriser/révoquer l'accès aux membres
  - Validation du profil complet (label, prénom, nom) avant autorisation
  - Extraction et stockage des métadonnées Google OAuth (avatar, email, nom)
  - Synchronisation automatique de l'avatar à chaque connexion

- **Affichage des avatars**
  - Avatars utilisateurs dans les cartes membres
  - Avatars propriétaires dans les cartes de location
  - Avatars dans la vue détail des locations (propriétaire et membre)
  - Mini avatars dans les badges du calendrier
  - Avatar utilisateur dans la sidebar de navigation
  - Fallback avec initiale si pas d'avatar

- **Fonctionnalités calendrier**
  - Bouton "Nouvelle location" directement dans la vue calendrier
  - Création de location en cliquant sur un jour du calendrier
  - Dates pré-remplies : jour cliqué comme début, dimanche suivant comme fin
  - Labels de dates avec jour de la semaine (ex: "Lundi 24 février 2026")
  - Jours cliquables avec effet hover visuel

- **Gestion des locations**
  - Statut modifiable directement dans la vue détail (Select interactif)
  - Hook personnalisé `useRentalModals` pour la gestion centralisée des modals

### Modifié

- **UX/UI**
  - Cursor pointer uniquement sur les cartes cliquables
  - Champ prix : possibilité d'effacer complètement le "0"
  - Section relevés électriques visuellement différenciée (fond gris, bordure)
  - Boutons Modifier/Supprimer alignés à droite dans la vue détail
  - Conversion correcte des dates UTC vers heure locale (12h au lieu de 11h)

- **Architecture**
  - Refactorisation : élimination de la duplication de code entre RentalsPage, CalendarPage, DashboardPage
  - Hook `useRentalModals` partagé pour la gestion des états et handlers
  - Gestion cohérente des modals de création/édition/détail/suppression

### Corrigé

- Apostrophes échappées dans JSX pour respecter `react/no-unescaped-entities`
- Warning ESLint `react-refresh/only-export-components` sur ErrorContext
- Type checking strict pour distinction création vs modification (vérification de `editing.id`)
- Gestion correcte des dates avec jour de la semaine dans les formulaires

---

## [0.1.0] - 2026-02-24

- Version initiale de l'application (première release publique)
