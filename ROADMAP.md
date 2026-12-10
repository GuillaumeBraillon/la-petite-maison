# 🗺️ Feuille de route — Audit & suivi des évolutions

> **Audit du 9 décembre 2026**, sur la version **0.3.59** (commit `b21666f`).
> Audit réalisé en lecture seule, sur le code et le SQL du dépôt et sur les Edge Functions présentes localement. Les fichiers de secrets (`.env`, `token.md`) n'ont pas été lus. La configuration du projet Supabase hébergé n'a pas été vérifiée : les points concernés sont marqués _à vérifier_.
>
> Il remplace, pour le suivi, l'audit du 31 août 2026 ([`projects/audit-la-petite-maison.md`](projects/audit-la-petite-maison.md)), qui reste disponible pour l'historique. Le statut de chacun de ses points figure dans la section [Suivi de l'audit d'août 2026](#-suivi-de-laudit-daoût-2026).

## Comment utiliser ce fichier

- Chaque sujet porte un **identifiant** (`SEC-01`, `DATA-02`…). Citez-le dans les messages de commit, les PR et le `CHANGELOG.md`.
- Une fois un sujet traité, cochez sa case et indiquez la version : `- [x] Corrigé en 0.3.61`.
- Ajoutez une ligne dans le [Journal des évolutions](#-journal-des-évolutions).
- Un nouveau problème ? Ajoutez une fiche dans la bonne priorité, avec l'identifiant suivant.

| Priorité         | Signification                                                        |
| ---------------- | -------------------------------------------------------------------- |
| 🔴 **P0**        | Faille de sécurité exploitable : à traiter immédiatement             |
| 🟠 **P1**        | Bug qui fausse ou perd des données                                   |
| 🟡 **P2**        | Fiabilité, cohérence financière, base de données, outillage          |
| 🟢 **P3**        | Qualité du code, performance, UX, accessibilité                      |
| Effort **S/M/L** | Moins d'une demi-journée / 1 à 2 jours / plus de 2 jours (indicatif) |

---

## 📌 Résumé exécutif

La base est saine :

- TypeScript strict, aucun `any` ;
- séparation claire `api.ts` / `apiCrud.ts` / `apiMappers.ts` ;
- RLS activée sur toutes les tables ;
- textes centralisés ;
- CI format + types + lint.

Points à traiter :

1. **Trois failles exploitables** :
   - avec la seule clé publique de l'app : la fonction `send-email` envoie des emails arbitraires (SEC-01) ;
   - avec un simple compte membre : vol de session de l'admin via une notification piégée (SEC-02) ;
   - avec un nouveau compte : usurpation d'identité à l'inscription (SEC-03).
2. **Des bugs faussent les données** :
   - paiements enregistrés à 0 € dans les Finances ;
   - fiche location périmée qui réécrit l'ancien état et provoque des notifications en double ;
   - champs vidés jamais enregistrés.
3. **Une partie du backend n'était pas versionnée** : trois Edge Functions et les policies du forum n'existaient que sur le poste local, et `schema.sql` n'était plus synchronisé. ✅ _Resynchronisé le 09/12/2026 (SEC-08, DB-01)._
4. **Aucun test automatisé, aucun environnement de préproduction** : le développement local pointe sur la base de production.

## 🎯 Top 10 — à faire en premier

| #   | ID                                        | Sujet                                                                   | Effort |
| --- | ----------------------------------------- | ----------------------------------------------------------------------- | ------ |
| 1   | [SEC-01](#sec-01)                         | Fermer le relais d'email ouvert `send-email`                            | M      |
| 2   | [SEC-02](#sec-02)                         | Bloquer les URL arbitraires dans les notifications (XSS)                | M      |
| 3   | [SEC-03](#sec-03)                         | Empêcher l'usurpation d'email à l'inscription                           | S      |
| 4   | [SEC-05](#sec-05)                         | Protéger `notify-deploy` par un secret                                  | S      |
| 5   | [SEC-08](#sec-08)                         | ✅ Versionner toutes les Edge Functions et le SQL du forum              | S      |
| 6   | [DATA-01](#data-01)                       | Paiements enregistrés à 0 €                                             | M      |
| 7   | [DATA-02](#data-02)                       | Fiche location périmée (doublons et écrasements)                        | S      |
| 8   | [DATA-03](#data-03) / [DATA-04](#data-04) | `previousStatus` manquant et champs vidés non enregistrés               | S      |
| 9   | [SEC-04](#sec-04)                         | Owner-éditeur : figer `email` / `auth_user_id` / `is_editor`            | S      |
| 10  | [DB-01](#db-01)                           | 🟡 Resynchroniser `schema.sql` (fait) ; baseline des migrations (reste) | M      |

---

## 🔴 P0 — Sécurité

### SEC-01

**`send-email` est un relais d'email ouvert** · Effort M

- [x] Corrigé en 0.3.61, déployé le 09/12/2026 (version 9 de la fonction, refus vérifiés : sans jeton et avec un jeton forgé → 401)
- [ ] Reste (phase 2) : générer le contenu des emails côté serveur
- **Constat** :
  - La fonction vérifie seulement la _présence_ d'un en-tête `Authorization: Bearer …`. Elle ne valide pas le jeton.
  - `directEmails` accepte n'importe quelle adresse, sans filtre.
  - `subject` et `htmlContent` sont transmis tels quels à Brevo.
- **Preuve** : `supabase/functions/send-email/index.ts:151-161` (contrôle Bearer), `:186-207` (`directEmails`), `:219-225` (payload Brevo).
- **Aggravant (vérifié en production le 09/12/2026)** : les 5 Edge Functions sont déployées avec `verify_jwt: false` (`supabase functions list`). La passerelle Supabase ne vérifie donc aucun jeton : n'importe quel `Authorization: Bearer x` suffit, sans même la clé anon. Cela concerne aussi `notify-deploy` (SEC-05) et `send-push`. Il faudra déclarer `verify_jwt` par fonction dans `supabase/config.toml` (`[functions.<nom>]`), sauf pour `calendar-ics` et `inactive-login-reminder`, qui doivent rester appelables sans JWT.
- **Impact** :
  - La clé anon est publique, puisqu'elle est dans le bundle JS. N'importe qui peut donc envoyer du HTML arbitraire à n'importe quelle adresse depuis l'expéditeur de La Petite Maison : phishing, épuisement du quota Brevo, réputation du domaine.
  - La réponse renvoie la liste `recipients`, ce qui permet de tester quels emails appartiennent à des membres.
  - Tous les destinataires sont dans `to:`, donc chacun voit l'adresse des autres.
- **Correctif** :
  - valider le JWT et `members.is_allowed`, comme `getCallerContext` dans `send-push` ;
  - n'accepter que des destinataires membres ;
  - construire le sujet et le HTML **côté serveur** à partir d'un type d'événement et des templates ;
  - un envoi par destinataire, ou en BCC ;
  - ne plus renvoyer `recipients`.
- **Réalisé en 0.3.61** (`supabase/functions/send-email/index.ts`) :
  - authentification : session d'un membre `is_allowed` vérifiée avec `auth.getUser`, ou clé service-role. La clé anon et les jetons invalides sont refusés (401/403) ;
  - destinataires limités aux membres autorisés. `directEmails` est réservé aux admins et au service-role ;
  - un envoi Brevo par destinataire ;
  - validation de la requête (types, longueurs, sujet sans retour à la ligne, 50 destinataires au maximum) ;
  - la réponse ne renvoie plus que `{ sent, failed }` ;
  - `verify_jwt` déclaré explicitement dans `supabase/config.toml`.
- **Risque résiduel (phase 2)** : un membre autorisé peut encore choisir le sujet et le HTML d'un email envoyé à d'autres membres. Correctif : passer un type d'événement et un `rentalId`, puis générer le contenu côté serveur à partir des templates (`src/services/emailTemplates.ts` à déplacer dans la fonction).

### SEC-02

**XSS stockée via l'URL des notifications** · Effort M

- [x] Corrigé en 0.3.62 : seuls les chemins relatifs de même origine sont acceptés, à trois niveaux (`send-push`, mapper `mapUserNotificationFromDb` + `UserInfoCard` via `src/utils/safeUrl.ts`, `sw.js`). `send-push` valide aussi le payload (type connu, titre et corps tronqués) et authentifie avant de lire le corps. `send-push` déployé le 09/12/2026 (version 17, identique au local ; refus vérifiés sans jeton et avec un jeton forgé). Aucune notification existante avec un lien externe (contrôle SQL = 0). Le front et `sw.js` partent au prochain push git.
- [x] En partie en 0.3.102 : CSP en `Content-Security-Policy-Report-Only` dans `vercel.json`, violations journalisées par l'Edge Function `csp-report` ; en-têtes `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` et `Permissions-Policy`. La restriction de `topic: "all"` est faite (SEC-06, 0.3.65).
- [ ] Reste : après quelques jours de journaux sans violation (`supabase logs --remote --service functions --search csp-violation`), passer l'en-tête en `Content-Security-Policy` (mode bloquant).
- **Constat** :
  - `send-push` reprend tel quel le `payload` fourni par l'appelant, y compris `url`, et le persiste dans `user_notifications`.
  - Le centre de notifications fait `window.location.assign(url)` sans contrôle.
  - Le service worker ouvre `data.url` sans vérifier l'origine.
  - Aucune Content Security Policy n'est définie.
- **Preuve** : `supabase/functions/send-push/index.ts:146` (`if (request.payload) return request.payload;`), `:447` (persistance), `src/components/ui/UserInfoCard.tsx:110`, `public/sw.js:76-90`, `vercel.json` (aucun en-tête).
- **Impact** : n'importe quel membre autorisé, `sub_member` compris, peut envoyer à tous (`topic: "all"`) une notification dont le lien exécute du JavaScript. Quand l'admin clique sur « Ouvrir », le jeton de session stocké en `localStorage` peut être volé et le compte admin pris. La variante push permet de rediriger vers un site de phishing.
- **Correctif** :
  - n'accepter que des **chemins relatifs de même origine** (`/…`) : à la fois dans `send-push`, dans `UserInfoCard` (`new URL(url, location.origin).origin === location.origin`) et dans `sw.js` ;
  - réserver le payload libre et `topic: "all"` aux admins et éditeurs (voir SEC-06) ;
  - ajouter une CSP dans `vercel.json`.

### SEC-03

**Usurpation d'identité à l'inscription** · Effort S

- [x] Corrigé en 0.3.62 (migration `20261209130000_members_bootstrap_insert_requires_auth_email.sql` + garde dans `createMember`). Migration appliquée en prod le 10/12/2026 (policy vérifiée dans le dump, `schema.sql` mis à jour). Contrôle SQL des fiches dont l'email diffère du compte rattaché : 0.
- **Constat** : la policy d'insertion `members_insert_own_bootstrap_row` passe dès que `auth_user_id = auth.uid()`. La colonne `email` est alors libre (`is_current_user_member_row` fait un **OU** entre l'uid et l'email).
- **Preuve** : `supabase/schema.sql` : fonction `is_current_user_member_row` et policy `members_insert_own_bootstrap_row`. `src/services/apiCrud.ts:68-80` : sur un conflit 23505, `createMember` réutilise la ligne existante, qui garde l'`auth_user_id` de l'attaquant.
- **Impact** : un inconnu se connecte avec Google, insère une demande « Marie Dupont, marie@famille.fr », et l'admin l'autorise en croyant reconnaître un proche. L'attaquant obtient le rôle choisi par l'admin, jusqu'à `admin`.
- **Correctif** :
  - dans le `WITH CHECK` de l'insert, exiger `lower(email) = public.current_auth_email()` ;
  - dans `createMember`, refuser de fusionner avec une ligne liée à un autre `auth_user_id`.

### SEC-04

**Un owner-éditeur peut réattribuer un membre autorisé** · Effort S

- [x] Corrigé en 0.3.64 : un validateur ne peut plus modifier `auth_user_id`, ni l'email d'un membre autorisé (migration `20261210100000_owner_editor_cannot_change_member_identity.sql`, champ grisé dans `MemberForm`). Migration appliquée le 10/12/2026 : dump de prod vérifié (nouvelle garde à 5 arguments, policy à jour, ancienne signature supprimée, plus d'`EXECUTE` pour `anon`), `schema.sql` régénéré. Le formulaire part au prochain push git.
- [x] Décision D6 appliquée en 0.3.94 : rôle et statut « Validateur » réservés à l'admin (permission `changeMemberRoles`, champs verrouillés dans `MemberForm`), et en base (migration `20261210200000_validators_cannot_change_roles.sql`, **à appliquer** : un validateur ne crée que des membres « Famille & Amis » et ne change ni rôle ni statut Validateur).
- **Constat** : `owner_editor_member_update_is_safe` ne contrôle que le rôle `admin` et la valeur de `is_allowed`. `email`, `auth_user_id`, `is_editor` et `owner_id` restent modifiables.
- **Preuve** : `supabase/schema.sql` : fonction `owner_editor_member_update_is_safe` et policy `members_owner_editor_update_non_admin`. L'UI permet déjà de modifier l'email (`MemberForm.tsx:140-142`).
- **Impact** : un éditeur peut basculer un membre autorisé vers un second compte à lui. Cela contourne `authorizeUsers: false` (`src/services/permissions.ts:108`).
- **Correctif** : figer `auth_user_id`, `is_editor` (et `email` une fois le compte lié) pour les non-admins, dans la fonction de garde.

### SEC-05

**`notify-deploy` n'authentifie pas l'appelant** · Effort S

- [x] Corrigé en 0.3.63 dans le code (secret `x-deploy-secret` / `NOTIFY_DEPLOY_SECRET`, comparaison en temps constant ; `ci.yml` l'envoie). `notify-deploy` déployé le 10/12/2026 (version 11, identique au local) : secret `NOTIFY_DEPLOY_SECRET` créé côté Supabase (tableau de bord) et GitHub ; sans secret ou avec un faux secret → 401 (vérifié). Secret vérifié par un appel de test (`testUserId`), qui a révélé un appel interne `notify-deploy` → `send-push` sans en-tête `Authorization` (`supabase-js@2` non figé) : corrigé (en-tête explicite, version figée) et redéployé le 10/12 (`notify-deploy` v14, `inactive-login-reminder` v6, identiques au local). Bout en bout confirmé au push de la 0.3.63 (CI : `{"success":true}` ; `send-push` : 5 destinataires, 10 abonnements, 10 envois, 0 échec).
- **Constat** : aucune vérification de l'appelant. La fonction crée un client service-role et diffuse un push à tous. Le paramètre `testUserId` permet de cibler un utilisateur précis.
- **Preuve** : `supabase/functions/notify-deploy/index.ts:9-43`, `.github/workflows/ci.yml:53-57` (clé anon seule).
- **Impact** : n'importe qui peut spammer tous les abonnés et remplir `user_notifications`.
- **Correctif** :
  - en-tête `x-deploy-secret` comparé à un secret de la fonction ;
  - ajout de ce secret dans `ci.yml` ;
  - supprimer `testUserId` ou le réserver au mode dry-run.

### SEC-06

**Durcir `send-push`** · Effort M

- [x] Corrigé en 0.3.65 dans `send-push` : destinataires limités aux membres autorisés (via `members.auth_user_id`, `listUsers` en secours), ciblage par identifiant réservé au service-role, `topic: "all"` réservé aux admins, `memberEmails` ≤ 50, plus d'`unresolvedMemberEmails` dans la réponse, demande d'accès : fiche membre requise et une alerte par 24 h. Déployé le 10/12/2026 (`send-push` v20, identique au local, `verify_jwt: false` conservé ; refus vérifiés sans jeton et avec un jeton forgé). Les 4 autres fonctions ont été redéployées à l'identique.
- [x] En partie en 0.3.103 : les abonnements push d'un membre désactivé, supprimé ou rattaché à un autre compte sont supprimés par un trigger (`trg_members_purge_push_subscriptions`), avec un nettoyage unique des membres déjà désactivés.
- [ ] Reste : un membre autorisé peut toujours envoyer un contenu libre aux autres membres via `memberEmails` (comme SEC-01 phase 2 pour les emails).
- **Constats** :
  - `topic: "all"`, `userIds` et `memberEmails` sont acceptés de **tout** membre autorisé (`send-push/index.ts:402-417`).
  - Les destinataires de `topic: "all"` ne sont pas filtrés sur `is_allowed` (`:242-247`). _Déjà signalé en août._
  - Les abonnements push des membres révoqués ou supprimés ne sont jamais purgés : la FK pointe vers `auth.users`, pas vers `members`.
  - `unresolvedMemberEmails` dans la réponse permet de tester l'existence d'un compte.
  - Un compte **non autorisé** peut déclencher sans limite des push `request_pending` vers les admins (`:370-420`).
  - Chaque appel parcourt tous les comptes avec `auth.admin.listUsers` (`:204-226`).
- **Correctif** :
  - restreindre les topics et le payload libre par rôle ;
  - joindre `members.is_allowed` aux destinataires ;
  - trigger de purge de `push_subscriptions` à la révocation ;
  - limiter les `request_pending` à un seul par compte ;
  - résoudre les emails via `members.auth_user_id` plutôt que `listUsers`.

### SEC-07

**Vérifier que « Confirm email » est activé en production** · Effort S

- [x] Vérifié le 10/12/2026 : la confirmation d'email est activée en production (`/auth/v1/settings` → `mailer_autoconfirm: false`). Un compte email/mot de passe non confirmé n'obtient pas de session, donc pas de JWT pour se rattacher à une fiche. Le réglage local de `config.toml` (`enable_confirmations = false`) ne concerne que la pile Docker locale.
- **Constat** : toute l'identité repose sur le claim `email` du JWT. `useAuthorization.ts:124-197` retrouve le membre par email puis réécrit son `auth_user_id`.
- **Impact** : si la confirmation d'email est désactivée sur le projet hébergé, un `signUp` avec l'email d'un membre existant (`LoginScreen.tsx:52`) permet de prendre son compte, admin compris. En local, `supabase/config.toml:228` a `enable_confirmations = false`.
- **Action** : contrôler le réglage dans le dashboard Supabase (Auth → Providers → Email). Ensuite, ne rattacher par email que si `email_confirmed_at` est renseigné.

### SEC-08

**Une partie du backend n'est pas versionnée** · Effort S

- [x] Fait le 09/12/2026 (non encore commité)
- **Constat** : la règle `.gitignore` `supabase/*` exclut `functions/send-email`, `functions/calendar-ics`, `functions/inactive-login-reminder` et `supabase/feedback.sql`, qui contient les **seules** policies RLS du forum de suggestions. Seuls `send-push` et `notify-deploy` sont suivis, parce qu'ils ont été ajoutés avant la règle.
- **Impact** : code non relu (SEC-01 y est invisible en revue), perdu si le poste disparaît, base non reproductible.
- **Réalisé** :
  - `.gitignore` versionne maintenant `supabase/functions/*/*.ts` (et `deno.json`) ainsi que `supabase/schema.sql`.
  - Le code local des 5 fonctions a été comparé au code **déployé** (`supabase functions download --use-api`) : identique, au formatage Prettier près pour `notify-deploy`.
  - Les policies du forum sont intégrées à `schema.sql` (DB-01). `supabase/feedback.sql` reste ignoré et devient redondant ; il peut être supprimé.

### SEC-09

**Points de sécurité secondaires** · Effort M (au total)

- [x] En partie en 0.3.87 : templates email échappés (`escapeHtml`, testé).
- [x] Données personnelles : tranché le 10/12 (D5), site familial, tous les membres autorisés peuvent voir les coordonnées des autres. Aucun changement.
- [x] Corrigé en 0.3.91 : migration `20261210180000_harden_guard_functions_and_image_bucket.sql` (gardes `restricted_rental_update_is_safe` et `owner_editor_member_update_is_safe` réservées aux membres concernés, `revoke execute … from public, anon` sur les trois fonctions `*_is_safe`, bucket limité à 5 Mo et aux images) et `calendar-ics` durcie (sauts de ligne et caractères de contrôle retirés, emails validés, URL http(s) seulement, dates invalides → 400). Côté app : `.ics` généré avec les mêmes règles (`calendarEvent.ts`, testé) et extension des photos déduite du type MIME.
- [x] Appliqué le 10/12 : migration enregistrée en production, `schema.sql` régénéré (gardes et `revoke` présents dans le dump), `calendar-ics` déployée (code identique au dépôt, testée en ligne : date invalide → 400, ligne piégée neutralisée).
- Les fonctions `current_member_*` restent exécutables par `anon` : toutes les policies sont déclarées `to public` et les appellent aussi pour un visiteur non connecté (elles ne renvoient rien sans session). Les retirer imposerait de passer les policies en `to authenticated`.
- Lien `.ics` public : il contient toujours le tarif et les notes de la location (choix assumé, site familial).
- **Données personnelles** : un `sub_member` peut lire via l'API l'email, l'adresse, `last_login` et `auth_user_id` de **tous** les membres, alors que l'UI lui masque la page Membres. Voir `schema.sql` (policy `members_select_allowed_users`), `src/services/api.ts:42` (`select("*")`) et la [décision D5](#-décisions-métier-à-trancher).
- **Fonctions `SECURITY DEFINER` exécutables par `anon`** : `restricted_rental_update_is_safe` (`schema.sql`) peut servir d'oracle sur une location dont on connaît l'UUID. Ajouter `revoke execute … from anon, public`.
- **Bucket `public-page-images`** : aucune liste de types MIME ni taille maximale (section Storage de `schema.sql`).
- **`calendar-ics`** : `attendees` n'est pas échappé et `\r` n'est pas filtré, ce qui permet d'injecter des lignes ICS. L'URL générée contient le tarif, les notes et l'email du propriétaire, et elle est envoyée par email (`src/services/calendarEvent.ts:97-108`, `:196-218`).
- **Templates email** : les noms des membres sont insérés sans échappement HTML (`src/services/emailTemplates.ts:105,118,213`).

---

## 🟠 P1 — Bugs qui faussent les données

### DATA-01

**Paiements enregistrés à 0 € dans les Finances** · Effort M

- [x] Corrigé en 0.3.66 : repli `price + electricity_cost` dans le trigger (migration `20261210120000_rental_payment_amount_fallback.sql`), total final calculé à l'enregistrement d'une location terminée, bouton « Marquer comme payé » limité aux locations terminées dans la fiche. Une location gratuite (0 €) est légitime (travaux) et reste à 0 €. Migration appliquée le 10/12/2026 (vérifiée dans le dump, `schema.sql` régénéré). Contrôle de l'existant : aucune location payée sans total final, aucun rattrapage nécessaire.
- **Constat** :
  - Le trigger SQL qui crée les revenus calcule `total_amount := greatest(coalesce(new.total_price, 0), 0)`.
  - Or `total_price` est souvent `NULL`. Il n'est calculé que lors d'une saisie dans le formulaire (`set()`), pas au passage à « Terminé » (`setValues`), et les créations restreintes envoient `totalPrice: undefined`.
  - « Marquer comme payé » est proposé **quel que soit le statut** dans la fiche détail. La carte, elle, le limite aux locations terminées.
- **Preuve** : `supabase/migrations/20261026103300_split_rental_income.sql:148` (fonction `sync_rental_financial_transaction` dans `schema.sql`), `src/components/rentals/RentalForm.tsx:91-100` et `:118-130`, `src/hooks/useRentalModals.ts:141`, `src/components/rentals/RentalDetail.tsx:131-142` vs `RentalCard.tsx:136`.
- **Impact** : une location réellement payée apparaît comme « Aucun encaissement » ou « Geste commercial ».
- **Correctif** :
  - fallback `coalesce(total_price, price + coalesce(electricity_cost, 0))` dans le trigger ;
  - calcul de `totalPrice` systématique dans le formulaire ;
  - bouton de paiement limité aux locations terminées dans la fiche.
  - Contrôle de l'existant : `select count(*) from rentals where is_paid and total_price is null;`

### DATA-02

**La fiche location reste périmée après une action** · Effort S

- [x] Corrigé en 0.3.67 : `useRentalModals` mémorise `selectedId` et relit la fiche dans `rentals` (`findRentalById`) ; `openEdit` part de l'état à jour. Testé (`rentalUtils.test.ts`).
- **Constat** : la location affichée (`selected`) n'est enregistrée qu'à l'ouverture de la fiche. Après un changement de statut ou de paiement, `onRefresh()` recharge la liste mais pas la fiche.
- **Preuve** : `src/hooks/useRentalModals.ts:27`, `:87`, `:98`. `src/components/rentals/RentalDialogs.tsx:85-100`.
- **Impact** :
  - Le sélecteur de statut revient à l'ancienne valeur. Si l'utilisateur re-sélectionne, la mise à jour et les notifications partent en double.
  - Le bouton « Marquer comme payé » garde son ancien libellé. Un second clic relance la mutation et le push.
  - **« Modifier » depuis cette fiche réécrit l'ancien état en base** : statut et paiement annulés sans avertissement.
  - C'est très probablement la vraie cause des « notifications en double » de l'audit d'août.
- **Correctif** : mémoriser `selectedId` et dériver la fiche avec `rentals.find((r) => r.id === selectedId)`.

### DATA-03

**`handleStatusChange` ne transmet pas `previousStatus`** · Effort S

- [x] Corrigé en 0.3.67 : statut précédent transmis, update conditionnel `.eq("status", previousStatus)` + `maybeSingle()` (conflit → message, aucune notification), statut identique ignoré. Testé (`apiCrud.test.ts`).
- **Preuve** : `src/hooks/useRentalModals.ts:241` : `await updateRental(rentalId, { status: newStatus });`. Dans `apiCrud.ts:140`, la condition `updates.status !== previousStatus` est donc toujours vraie.
- **Impact** : la notification part même si le statut n'a pas changé. La garde ajoutée en 94d7732 dépend d'un état client qui peut être périmé.
- **Correctif** :
  - passer `targetRental.status` en 3e argument ;
  - rendre l'update conditionnel (`.eq("status", previousStatus)`) et ne notifier que si une ligne a été modifiée.

### DATA-04

**Un champ vidé n'est jamais enregistré** · Effort S

- [x] Corrigé en 0.3.68 : `"subMemberId" in rental` / `"notes" in rental` dans `mapRentalToDb` (clé vide → `null`). Champ « Famille & Amis » figé en modification pour les profils restreints (la RLS l'interdit). Testé (`apiMappers.test.ts`).
- **Constat** : `mapRentalToDb` ignore les valeurs `undefined`. Or le formulaire met `undefined` pour vider le membre (`subMemberId`) ou les notes.
- **Preuve** : `src/services/apiMappers.ts:141-147`, `src/components/rentals/RentalForm.tsx:275`, `:303`, `:413`.
- **Impact** : effacer des notes ou retirer le membre « Famille & Amis » n'a aucun effet. Au changement de propriétaire, l'ancien sub_member reste rattaché à la location.
- **Correctif** : utiliser `null` explicite dans le formulaire, ou tester `"subMemberId" in rental` dans le mapper, comme c'est déjà fait pour `electricityCost`.

### DATA-05

**Un prix à 0 € est recalculé à l'édition** · Effort S

- [x] Corrigé en 0.3.66 : tarif automatique seulement si aucun tarif n'est fourni (`rentalFormUtils.ts`). Les locations gratuites sont légitimes (travaux).
- **Preuve** : `src/components/rentals/rentalFormUtils.ts:70`, `if (!initialValues?.price)` : 0 est traité comme une valeur absente.
- **Impact** : modifier un séjour gratuit applique le tarif automatique.
- **Correctif** : `if (initialValues?.price === undefined)`.

### DATA-06

**Double clic sur le paiement et le vote, push réels en local** · Effort S

- [x] En partie en 0.3.67 : garde « action en cours » sur le statut et le paiement dans `useRentalModals`.
- [x] Terminé en 0.3.71 : garde double clic sur le vote des suggestions (la contrainte unique `(message_id, member_id)` existait déjà) et garde `isLocalEnv()` sur `notifyPaymentToggled`.
- **Constat** :
  - Le bouton de paiement et le vote ne sont pas désactivés pendant la requête.
  - `notifyPaymentToggled` est le seul déclencheur sans garde `isLocalEnv()`. Comme il n'existe qu'un projet Supabase (prod), un test local envoie de vrais push à la famille.
  - Le vote fait un « lire puis écrire » non atomique.
- **Preuve** : `src/components/rentals/RentalCard.tsx:139-148`, `RentalDetail.tsx:131-141`, `src/hooks/useRentalModals.ts:266-300` et `:277`, `src/pages/SuggestionsPage.tsx:132-144`, `src/services/apiCrud.ts:377-404`.
- **Correctif** :
  - état « en cours » sur ces boutons ;
  - garde `isLocalEnv()` ;
  - vote en `upsert` avec contrainte unique `(message_id, member_id)`, dont l'existence est à vérifier.

### DATA-07

**Écrasement concurrent du statut de paiement** · Effort M

- [x] Corrigé en 0.3.70 : le formulaire n'envoie que les champs modifiés (`buildRentalChanges`, testé), jamais `isPaid`. Reste possible : deux personnes qui modifient le **même** champ en même temps (le dernier gagne), acceptable à cette échelle.
- **Constat** : l'enregistrement du formulaire envoie la ligne **entière**, `isPaid` compris tel qu'il était à l'ouverture, sans contrôle de version.
- **Preuve** : `src/hooks/useRentalModals.ts:119`, `src/services/apiCrud.ts:133`.
- **Impact** : A ouvre le formulaire, B marque la location payée, A enregistre. Le paiement est annulé et le trigger annule les transactions, sans notification.
- **Correctif** :
  - n'envoyer que les champs modifiés ;
  - exclure `isPaid` du formulaire ;
  - ou contrôle optimiste sur `updated_at`.

### DATA-08

**Le revenu reste après suppression ou rejet d'une location payée** · Effort M

- [x] Corrigé en 0.3.69 (décision D3 : option 1, suppression d'une location payée ou terminée réservée aux validateurs). Migration `20261210160000_rental_removal_voids_income.sql` : revenus annulés à la suppression (trigger BEFORE DELETE) et au refus (location repassée non payée), policies de suppression restreintes ; même règle dans `getRentalActionPermissions` (testée). Suppression refusée par la RLS désormais détectée dans `deleteRental` (plus de faux « Location supprimée »). Migration appliquée le 10/12 ; contrôle en production : aucun revenu orphelin existant.
- **Constat** :
  - La FK `rental_id … on delete set null` conserve la transaction active.
  - Le trigger ne réagit pas au passage en `rejected`.
  - La transaction orpheline n'est plus modifiable via l'API, car la policy est limitée à `source = 'manual'`.
  - Un `sub_member` ou un owner non-éditeur peut supprimer sa location, même payée ou terminée.
- **Preuve** : `supabase/migrations/20261026_add_financial_management.sql:72`, `schema.sql` : trigger `trg_sync_rental_financial_transaction` (insensible au champ `status`), policies `rentals_owner_delete_own_scope` et `rentals_sub_member_delete_own_scope`. `src/services/permissions.ts:185-186`.
- **Correctif** :
  - annuler (`voided_at`) les transactions liées à la suppression ou au rejet ;
  - interdire la suppression d'une location payée ou terminée aux non-éditeurs (voir [décision D3](#-décisions-métier-à-trancher)).

### DATA-09

**Rien n'empêche deux réservations sur les mêmes dates** · Effort M

- [x] Décision D1 (10/12/2026) : **avertir sans bloquer**. Fait en 0.3.68 : `findOverlappingRentals` + `RentalOverlapWarning` dans le formulaire (locations en attente ou confirmées ; séjours qui se suivent non signalés). Pas de contrainte en base, des demandes concurrentes restent possibles.
- **Constat** : aucune contrainte d'exclusion en base, aucun contrôle de chevauchement dans l'UI. La seule contrainte est `end_date > start_date`.
- **Preuve** : `supabase/schema.sql`, contrainte `rentals_date_order_chk`.
- **Correctif** (si le chevauchement est interdit) :
  - extension `btree_gist` ;
  - `exclude using gist (tstzrange(start_date, end_date) with &&) where (status in ('pending','confirmed'))` ;
  - alerte dans le formulaire.

### DATA-10

**Les dates d'une location confirmée sont modifiables sans prévenir** · Effort S/M

- [x] Décision D2 (10/12/2026) : **repasser en attente**. Fait en 0.3.68 : garde RLS (migration `20261210140000_restricted_rental_date_change_requeues.sql`) + `requiresRevalidation` dans `useRentalModals`, avertissement dans le formulaire, validateurs notifiés via le changement de statut. Migration appliquée le 10/12/2026 (vérifiée dans le dump, `schema.sql` régénéré), front publié dans la foulée.
- **Constat** : un `sub_member` ou un owner non-éditeur peut déplacer les dates d'une location **confirmée**, tant que le prix suit la formule automatique. Aucune notification n'est envoyée, puisque le statut ne change pas.
- **Preuve** : `supabase/schema.sql` : fonction `restricted_rental_update_is_safe`, policies `rentals_owner_update_own_scope` et `rentals_sub_member_update_own_scope`. `src/components/rentals/RentalForm.tsx:210-212`. `src/services/apiCrud.ts:140`.
- **Correctif** : repasser la location en `pending` lors d'un déplacement, ou notifier les validateurs.

---

## 🟡 P2 — Fiabilité, finances, base de données, outillage

### FIN-01

**Le montant d'une location est calculé de 4 façons** · Effort M

- [x] En partie en 0.3.81 : une seule fonction « montant dû » (`getRentalAmountDue`, règle du trigger) utilisée par le tableau de bord, les notifications et les Finances ; test de parité entre `getAutoRentalPrice` et `auto_rental_price` (écart sur « 0 personne » corrigé côté TS).
- [x] Terminé en 0.3.107 : code fixe (`rentals`, `owner_contributions`) des catégories système, utilisé par le trigger de paiement, les policies et l'application (migration `20261212000000_financial_category_codes.sql`).
- **Constat** : le même montant est calculé différemment selon l'endroit.

  | Endroit                                                                   | Formule                                            |
  | ------------------------------------------------------------------------- | -------------------------------------------------- |
  | Trigger SQL                                                               | `total_price` sinon 0                              |
  | `getProjectedRentals` (`financialCalculations.ts:135`)                    | `totalPrice ?? 0` (terminée) / `price` (confirmée) |
  | Tableau de bord (`DashboardStats.tsx:226`)                                | `totalPrice ?? price`                              |
  | Notifications (`rentalNotifications.ts:383`, `emailNotifications.ts:175`) | `totalPrice ?? price`                              |

- Le tarif automatique est dupliqué en TS (`src/utils/rentalUtils.ts:171-176`) et en SQL (fonction `auto_rental_price` dans `schema.sql`, utilisée par la RLS). S'ils divergent, la RLS rejette les demandes.
- Les catégories financières protégées sont identifiées **par leur nom**, à 4 endroits (`financialCategories.ts:3`, `FinancialsPage.tsx:178,452`, policies SQL).
- **Correctif** :
  - une seule fonction « montant dû » ;
  - le tarif calculé côté SQL uniquement, ou des tests qui comparent les deux implémentations ;
  - un identifiant stable (`code`) pour les catégories système.

### FIN-02

**Les colonnes du récapitulatif annuel ne s'additionnent pas au solde** · Effort M

- [x] Corrigé en 0.3.80 : colonne « Versements » sur la date de transaction (`contributionIncomeCents`, testé) ; le suivi attendu / reçu reste rattaché à l'échéance.
- **Constat** : « Versements reçus » est rattaché au mois de l'**échéance**, alors que le solde utilise la **date de la transaction**. Un versement lié à une échéance disparue n'apparaît dans aucune colonne de revenus, mais reste dans le solde.
- **Preuve** : `src/services/financialCalculations.ts:148-164`, `src/components/finances/FinancialYearBreakdown.tsx:25-36`.

### FIN-03

**Modifier un échéancier déjà utilisé réécrit l'historique** · Effort M

- [x] Corrigé en 0.3.105 : dès qu'un versement (non annulé) est reçu, le propriétaire, le montant, la fréquence, le jour et la date de début d'un échéancier sont figés, dans l'app (`OwnerContributionScheduleModal`, `getLatestReceivedDueDates`, testé) et en base (trigger `trg_owner_contribution_schedules_guard_history`). La date de fin reste modifiable sans pouvoir précéder la dernière échéance payée. Pour changer de montant ou de rythme : arrêter puis créer une nouvelle configuration.
- **Constat** :
  - « Modifier » reste disponible même quand des versements ont été reçus.
  - Changer le jour, la date de début ou la fréquence casse le rapprochement, qui se fait sur la clé `scheduleId:dueDate`.
  - Changer le montant modifie rétroactivement les montants attendus.
  - Changer de propriétaire laisse les transactions sur l'ancien.
- **Preuve** : `src/components/finances/OwnerContributionSection.tsx:172`, `src/services/financialCalculations.ts:91-92`, `:122`.
- **Correctif** : versionner les échéanciers (désactiver l'ancien, créer un nouveau), ou bloquer en base la modification des champs structurants une fois des versements reçus.

### FIN-04

**La première échéance peut être perdue** · Effort S

- [x] Tranché le 10/12 (D7) : aucun changement. Les versements ne suivent pas de date stricte (site familial, chacun verse quand il veut, même le mois suivant) ; les échéances ne servent que de repère. Pour mémoire : corriger le calcul change les dates d'échéance des échéanciers trimestriels ou annuels dont le jour de versement précède le jour de début : les versements déjà reçus, rattachés par `scheduleId:dueDate`, seraient détachés (voir FIN-03). Pour un échéancier mensuel, rien ne change.
- **Constat** : la boucle commence au mois de `start_date` puis ignore les échéances antérieures. Par exemple, un échéancier annuel qui commence le 15/03 avec un versement le 1er ne génère **aucune** échéance la première année.
- **Preuve** : `src/services/financialCalculations.ts:104-113`.

### FIN-05

**Les transactions importées sans date sont invisibles** · Effort S

- [x] Corrigé en 0.3.73 : encart dans le Résumé des Finances (nombre, total, liste), masqué s'il n'y en a aucun. Pour les dater, il faut encore passer par SQL (les revenus de location ne sont pas modifiables depuis l'app).
- **Constat** : la migration importe des paiements avec `transaction_date = NULL` et annonce qu'ils seront « signalés ». En réalité, ils sont exclus de la liste, du résumé et du cumul.
- **Preuve** : `supabase/migrations/20261026_add_financial_management.sql:221-236`, `src/pages/FinancialsPage.tsx:73-77`, `financialCalculations.ts:149`, `:189`.
- **Contrôle** : `select count(*) from financial_transactions where transaction_date is null and voided_at is null;`

### FIN-06

**Fuseau horaire, arrondis, volume** · Effort M

- [x] En partie en 0.3.72 : `isInPeriod`, la date « Retiré le » et le nom du fichier `.ics` utilisent le jour à Paris (`toParisDateString`, testé) ; le total est arrondi au centime (`computeRentalTotal`).
- [x] Terminé en 0.3.104 : `electricity_cost` limité à 2 décimales et positif (contrainte `rentals_electricity_cost_check`, valeurs existantes arrondies ; le type n'est pas changé car des policies utilisent la colonne), arrondi au centime dans `mapRentalToDb` ; locations, transactions, messages et votes des Suggestions lus par pages de 1000 (`fetchAllPages`, testé), plus de troncature silencieuse.
- **Fuseau horaire** :
  - `isInPeriod` tronque la date en UTC (`slice(0, 10)`) **avant** la conversion vers Europe/Paris, qui devient inatteignable. Une location qui commence entre minuit et 2 h le 1er du mois tombe dans le mauvais mois (`financialCalculations.ts:78`).
  - Même problème dans `FinancialsPage.tsx:68-71` et dans le nom du fichier `.ics`.
- **Arrondis** :
  - `totalPrice = price + electricityCost` est une addition en flottants (`RentalForm.tsx:129`).
  - `electricity_cost` est en `numeric` sans précision fixe.
- **Volume** :
  - aucune pagination, et `max_rows = 1000` (`supabase/config.toml:18`) : au-delà, les données sont **tronquées sans avertissement**. Concerne les transactions comme les locations.

### NOTIF-01

**Les notifications partent du navigateur, sans garantie** · Effort L

- [ ] À faire
- **Constat** :
  - Après chaque écriture, le client enchaîne `getRentalActors`, `getNotificationAudiences`, `getSession` et `fetchCurrentMember`, **deux fois** (une pour le push, une pour l'email), puis jusqu'à 4 appels `send-push` et 4 appels `send-email`.
  - Si l'onglet ou la PWA se ferme juste après « Enregistrer », les notifications sont perdues.
  - La création d'une location coûte 10 à 11 requêtes.
- **Preuve** : `src/services/apiCrud.ts:120-123`, `:141-151`, `:167-170`. `src/services/rentalNotifications.ts:156-159`. `src/services/rentalActorsService.ts:38`, `:82-87`.
- **Cible** :
  - trigger `AFTER INSERT/UPDATE/DELETE` qui écrit dans une table `notification_outbox` ;
  - Database Webhook ou Edge Function qui traite l'outbox, avec déduplication et nouvelles tentatives ;
  - supprime aussi le contournement `isLocalEnv()`.

### NOTIF-02

**Notifications redondantes ou incohérentes** · Effort M

- [x] Tranché le 10/12 (D4) : les 3 canaux et la notification de l'auteur sont **voulus**, aucun changement.
- [x] Corrigé en 0.3.97 : l'email « demande remise en attente » part aussi aux autres propriétaires et aux validateurs, comme le push ; la recherche des noms est retentée une fois, et le repli devient « membre inconnu » (`UNKNOWN_MEMBER_NAME`, `messageCatalog.ts`).
- **Constat** :
  - Chaque destinataire reçoit sur 3 canaux : ligne in-app, push et email.
  - L'auteur d'une action est notifié de sa propre action.
  - Le push diffuse le passage en `pending`, pas l'email.
  - Si la recherche des acteurs échoue, le nom affiché est « membre », et ce texte part dans les push et les emails.
- **Preuve** : `src/services/rentalMessageBuilder.ts:55-56`, `src/services/emailNotifications.ts:138`, `src/services/rentalActorsService.ts:43`, `:66`.
- **Voir** la [décision D4](#-décisions-métier-à-trancher).

### NOTIF-03

**Les Suggestions ne préviennent personne** · Effort S · _Demande du 10/12/2026_

- [x] Corrigé en 0.3.98 : une suggestion ou une réponse publiée envoie un push (type `suggestion_posted`, lien vers la page) et un email à tous les membres autorisés, sauf l'auteur (`suggestionNotifications.ts`, appelé par `createSuggestionMessage`). Migration `20261210240000_user_notifications_suggestion_type.sql` appliquée et `send-push` déployé.
- **Constat** : la page Suggestions est peu connue et peu utilisée ; rien n'avertit les membres d'une nouvelle publication.

### DB-01

**`schema.sql` désynchronisé et dangereux** · Effort M

- [x] `schema.sql` resynchronisé le 09/12/2026 (non encore commité)
- [ ] Reste : migration « baseline » pour rendre les migrations rejouables
- **Constat initial** (ancien `schema.sql`) :
  - la policy DELETE des échéanciers était absente (présente seulement dans `migrations/20261030120000…`) ;
  - la garde de réactivation des échéanciers était obsolète ;
  - les policies du forum étaient absentes (dans `feedback.sql`, non versionné) ;
  - `sync_rental_financial_transaction` contenait une variante jamais déployée ;
  - le fichier référençait une migration inexistante ;
  - ⚠️ il **contenait des `drop table … cascade`** : l'exécuter sur la production aurait effacé les données.
- **Réalisé** :
  - État de la production relevé le 09/12/2026 : les 6 migrations locales sont toutes appliquées (`supabase migration list --remote`).
  - `supabase/schema.sql` est désormais un **instantané fidèle de la production** (`supabase db dump --remote`, schéma seul), complété par la section Storage (bucket et 3 policies, relevées dans `pg_policies`). Il ne contient **aucun `DROP`**. L'en-tête du fichier explique comment le régénérer.
  - Objets présents en production et découverts à cette occasion : 4 fonctions héritées `get_current_member_id` / `_role` / `_owner_id` / `_is_editor`, utilisées ni par l'app ni par les policies (supprimées en 0.3.115, migration `20261213000000_drop_legacy_member_functions.sql`), et `rls_auto_enable` (gérée par la plateforme).
- **Reste à faire** :
  - Les migrations ne sont toujours pas rejouables : les tables de base (`members`, `rentals`…) n'existent dans aucune migration, et `seed.sql` (référencé dans `config.toml`) est absent. `supabase db reset` reste impossible.
  - Correctif : créer `supabase/migrations/<horodatage>_baseline.sql` à partir de l'instantané, archiver les 6 migrations existantes, puis `supabase migration repair` sur la production pour marquer la baseline comme appliquée. Cette dernière étape **écrit dans l'historique des migrations de la prod** : à faire avec DB-02 (Docker ou projet de staging pour valider).

### DB-02

**Pas d'environnement de préproduction** · Effort M

- [ ] À faire
- **Constat** : un seul projet Supabase (`prod` dans `package.json`), utilisé aussi en développement local. Chaque test local écrit en production et peut notifier la famille (voir DATA-06).
- **Correctif** : Supabase local (`supabase start`, une fois DB-01 traité) ou projet de staging, avec `"linkable": false` sur la prod dans `package.json`.

### OPS-01

**Aucun test automatisé** · Effort M

- [x] Mis en place en 0.3.67 : Vitest 3, `npm test` en CI, 62 tests (0.3.68) sur `financialCalculations`, `rentalUtils`, `permissions`, `apiMappers`, `rentalFormUtils`, `safeUrl`, `apiCrud.updateRental` (Supabase simulé).
- [x] En partie en 0.3.114 : tests de composants et de hooks (React Testing Library + jsdom, `TestAppProviders`) sur `useRentalModals`, `FinancialTabs` et `FinancialTransactionCreateRow` ; `changelogParser` couvert via `releaseNotes.test.ts` (0.3.110).
- [ ] Reste : tests des autres composants (formulaire de location, fiche, calendrier), tests SQL des policies (demande DB-02).
- **Cibles prioritaires** (fonctions pures, Vitest) :
  - `src/services/financialCalculations.ts` (échéances, périodes, centimes) ;
  - `src/utils/rentalUtils.ts` (tarif automatique, durées, dimanche midi) ;
  - `src/services/permissions.ts` (matrice des rôles) ;
  - `src/services/apiMappers.ts` (champs vidés, voir DATA-04) ;
  - `src/services/changelogParser.ts`.
- Ajouter `npm test` à la CI.

### OPS-02

**CI et release** · Effort S

- [x] En partie en 0.3.84 : Node 22, `npm ci` sans `--legacy-peer-deps`, release après CI verte et une release par version manquante (le tag local du hook post-commit n'est plus en conflit tant qu'il n'est pas poussé).
- [x] Correctif après le premier passage (push de la 0.3.88) : 403 de GitHub sur le tag de v0.3.70, car le jeton des Actions ne peut pas taguer un commit dont les workflows diffèrent de `main`. Le script publie sur le tag déjà poussé s'il existe, sinon il se replie sur le commit de la CI.
- [ ] Reste : dans Vercel (Settings → Deployment Checks → « Add checks » → « Import from GitHub »), ajouter le check `test` du workflow CI pour que la mise en production attende une CI verte.
- La CI utilise Node 20 (fin de vie en avril 2026) : passer à Node 22 ou 24.
- `npm ci --legacy-peer-deps` masque des conflits de dépendances.
- `release.yml` crée le tag et la release **sans attendre la CI** (pas de `needs`).
- Le tag est créé deux fois, par le hook post-commit local et par le workflow, d'où un conflit possible avec `git push --tags`.
- Vérifier que Vercel ne déploie pas si la CI échoue.

### OPS-03

**Hook pre-commit trop large et non partagé** · Effort S

- [x] En partie en 0.3.85 : hooks versionnés dans `.githooks/` et `npm run hooks:install` (pas encore activé sur ce poste).
- [x] Tranché le 10/12 : on garde `git add -A` (chaque commit embarque tout ce qui a changé dans le dossier, ce qui convient à un seul développeur). Seule précaution : ne pas laisser traîner de fichiers non voulus dans le dossier avant un commit.
- **Constat** : `.git/hooks/pre-commit` lance `npm run fix`, qui reformate **tout** le dépôt, puis `git add -A`. Les fichiers non suivis et les modifications volontairement non indexées partent dans le commit. Les hooks vivent dans `.git/hooks/`, donc ils ne sont ni versionnés ni partagés.
- **Correctif** :
  - déplacer les hooks dans `.githooks/` et lancer `git config core.hooksPath .githooks` (ou utiliser Husky) ;
  - ne formater et ne restager que les fichiers déjà indexés (`git diff --cached --name-only`).

### OPS-04

**Le dernier commit n'a pas d'entrée de changelog** · Effort S

- [x] Corrigé en 0.3.60 (entrée intégrée à la version 0.3.60)
- `b21666f` (07/12, config Supabase) n'a d'entrée ni dans `CHANGELOG.md` ni dans `WHATS_NEW.md`. La dernière entrée est la 0.3.59 du 02/11.

### OPS-05

**Chaque version déclenche une notification, même sans nouveauté visible** · Effort S

- [x] Corrigé en 0.3.110 : une version technique a une entrée `WHATS_NEW.md` sans puce (`_Version technique : rien ne change pour vous._`). La modal « Nouveautés » l'ignore, et `ci.yml` n'envoie la notification de mise à jour que si une des versions poussées depuis le dernier push a des nouveautés (`scripts/should-notify-deploy.ts`, testé via `src/services/releaseNotes.ts`).
- **Constat** : le hook pre-commit exige une entrée `WHATS_NEW.md` par version, et la CI notifiait tous les membres dès que la version changeait. Une refactorisation produisait donc une notification et une fenêtre « Nouveautés » sans intérêt (« Rien de visible »). La comparaison `HEAD` / `HEAD^` ignorait aussi les versions des commits précédents d'un même push.

---

## 🟢 P3 — Qualité du code, performance, UX, accessibilité

### FE-01

**La page Finances perd son état à chaque rafraîchissement** · Effort S

- [x] Corrigé en 0.3.74 : écran de chargement au premier chargement seulement, `refresh` stable (`currentMember` lu via une ref).
- **Constat** :
  - `useFinancials` repasse `loading` à `true` à chaque `refresh`, et la page affiche alors `<LoadingScreen />`, ce qui démonte toute la page.
  - Résultats : saisie en ligne perdue, « Historique » refermé, flash après chaque action.
  - Le rafraîchissement du jeton Supabase change l'identité de `currentMember` et déclenche le même effet.
- **Preuve** : `src/hooks/useFinancials.ts:25-27`, `:50`. `src/pages/FinancialsPage.tsx:446`. `src/App.tsx:174-207`, `:385`.

### FE-02

**Le filtre « propriétaire » se réinitialise après chaque action** · Effort S

- [x] Corrigé en 0.3.74 : l'effet dépend de la valeur par défaut (chaîne), plus de l'objet `currentMember`.
- **Preuve** : `src/pages/RentalsPage.tsx:104-111`. L'effet dépend de `currentMember`, qui est recréé à chaque `refresh()` (`App.tsx:161`).

### FE-03

**Les erreurs s'affichent trois fois** · Effort S

- [x] Corrigé en 0.3.90. Règle retenue, pensée pour des membres peu à l'aise avec l'ordinateur : une erreur ouvre une seule fenêtre (`ErrorModal`) avec un grand bouton « Envoyer l'erreur » pour la transmettre à l'administrateur ; plus de toast d'erreur ni d'encadré en double. Seule l'erreur de chargement de Finances reste dans la page, avec « Réessayer ».
- **Constat** : un toast, `setError` sur le contexte global (qui ouvre la modale `ErrorModal`) et `<ErrorDisplay>` en ligne.
- **Exemples** : `useRentalModals.ts:161-166`, `SuggestionsPage.tsx:71-76`, `MembersPage.tsx:96-103`, `FinancialsPage.tsx:183-192`.
- **Correctif** : définir une règle unique, par exemple toast pour les échecs d'action et inline pour les erreurs de chargement.

### FE-04

**Écran d'erreur après un déploiement** · Effort S

- [x] Corrigé en 0.3.74 : `importWithReload` recharge la page une fois si le chunk est introuvable (testé). Le flux « nouvelle version disponible » reste dans PWA-01.
- **Constat** : un onglet ouvert avant un déploiement demande l'ancien chunk de la page Finances, qui renvoie 404. Il tombe sur l'`ErrorBoundary` racine, et « Réessayer » ne fait rien : `React.lazy` garde la promesse rejetée.
- **Preuve** : `src/components/app/AppViewRouter.tsx:11-14`.
- **Correctif** : recharger la page sur une erreur de chunk, et proposer « nouvelle version disponible » (voir PWA-01).

### FE-05

**Texte perdu en cas d'erreur dans les Suggestions** · Effort S

- [x] Corrigé en 0.3.75 : les handlers renvoient un booléen ; la saisie n'est vidée qu'en cas de succès.
- **Constat** : les handlers de la page interceptent l'erreur. Le composant enfant croit donc à un succès et vide sa saisie : nouveau message, réponse ou édition.
- **Preuve** : `src/components/suggestions/SuggestionMessageForm.tsx:17-18`, `SuggestionMessageList.tsx:46-48`, `SuggestionMessageCard.tsx:68-70`.

### FE-06

**Composants et fichiers trop gros, prop drilling, refetch complet** · Effort L

- [x] En partie en 0.3.108 : `App.tsx` découpé (492 → 94 lignes) en `useAuthSession`, `useAppData`, `useAppNavigation`, `useDebugImpersonation`, `AppShell`, `navItems`, `deepLink`.
- [x] En partie en 0.3.109 : `FinancialsPage` découpée (738 → 286 lignes) en `useFinancialMutations`, `FinancialMovementsTab`, `FinancialTransactionFilters`, `FinancialTabs` et `utils/financialPeriod.ts`.
- [x] En partie en 0.3.111 : `FinancialTransactionList` découpée (535 → 83 lignes), lignes préparées une fois pour le tableau et les cartes (`utils/financialTransactionList.ts`).
- [x] En partie en 0.3.112 : props des composants et pages sorties de `types.ts` vers `componentProps.ts` (761 → 372 lignes, plus d'import inversé).
- [x] Terminé en 0.3.113 : contexte de données `AppDataContext` (plus de prop drilling vers les pages) et mise à jour locale des locations après une action au lieu du rechargement complet.
- **Composants à découper** :
  - `FinancialsPage.tsx` (786 lignes) : hook `useFinancialMutations`, puis un composant par onglet.
  - `FinancialTransactionList.tsx` (532 lignes) : vue desktop et vue mobile dupliquées.
  - `App.tsx` (476 lignes) : hooks `useAppData`, `useAuthSession`, `useDeepLink`, `useDebugImpersonation`.
  - `types.ts` (655 lignes) : environ 45 interfaces de props mélangées aux types métier, et un import inversé depuis `services/changelogParser`.
- **Prop drilling** : AppShell → AppViewRouter (15 props) → pages → `RentalDialogs` (environ 20 props). Un contexte de données (membres, locations, membre courant, refresh) le supprimerait.
- **Refetch complet** : chaque action recharge le membre courant, tous les membres et toutes les locations. Or `createRental` et `updateRental` renvoient déjà la ligne : il suffit de patcher l'état local.

### FE-07

**Code mort** · Effort S

- [x] Corrigé en 0.3.76 : tout ce qui est listé ci-dessous a été retiré (`MEMBER_ROLE_LABEL_MAP`, `MEMBER_ROLE_LIST` et `MEMBER_ROLE_BADGE_VARIANT_MAP` sont utilisés et restent).
- **Fichiers et exports inutilisés** :
  - `src/hooks/usePermissions.ts` (fichier entier) ;
  - `parseChangelogForVersion`, seul utilisateur de l'import `CHANGELOG.md?raw` (82 Ko) ;
  - `parseWhatsNewForVersion`, `getCurrentPushSubscriptionRecord`, `hasPermission`, `getMemberRoleLabel`, `MEMBER_ROLE_*_MAP`, le type `NotificationPayload`.
- **Divers** :
  - `CACHE_NAME` dans `public/sw.js` ;
  - l'appel à `useRentalModals` dans `DashboardPage.tsx:23` ;
  - `handleSignOut` défini deux fois dans `App.tsx`.

### FE-08

**Écarts aux conventions du projet** · Effort M

- [x] En partie en 0.3.71 et 0.3.77 : `isLocalEnv` centralisé, textes de toast dans `messageCatalog`, statuts depuis `rentalStatus.ts`, `logger` au lieu de `console.error`.
- [x] Terminé en 0.3.106 : snake_case regroupé dans `apiMappers.ts`.
- ~~**snake_case hors des mappers**~~ (0.3.106) : `App.tsx:355-363`, `hooks/useAuthorization.ts`, `services/rentalActorsService.ts`, plusieurs fonctions d'`apiCrud.ts` (catégories, suggestions, page publique), `services/pushNotifications.ts:113`. Les noms de colonnes restent dans les filtres et `select` des requêtes.
- ~~**Textes hors `messageCatalog`**~~ (0.3.77) : environ 21 textes de toast écrits en dur, surtout dans `useRentalModals.ts`.
- ~~**`console.error`**~~ (0.3.77) au lieu du logger : `apiCrud.ts:342`.
- ~~**`isLocalEnv()` dupliqué** avec un comportement différent~~ : centralisé dans `src/utils/env.ts` (0.3.71).
- ~~**Libellés de statut écrits en dur**~~ (0.3.77) dans `RentalDetail.tsx` et `RentalForm.tsx` au lieu de `rentalStatus.ts`.

### PERF-01

**Performance** · Effort M

- [x] En partie en 0.3.78 : `PublicPage` chargée à la demande (le reste de l'app reste dans le bundle principal, y compris pour un visiteur de `/presentation`) ; contexte des toasts scindé, donc plus de re-rendu global à chaque toast ; import nommé de la version.
- [x] `schoolHolidaysService` en 0.3.79 : une requête `group_by`, cache `localStorage` de 7 jours, promesse partagée.
- [x] `useMemo` des calculs lourds et des liens calendrier par carte en 0.3.86.
- [x] Début des vacances corrigé en 0.3.89 (le vendredi était affiché au lieu du samedi, confirmé par un test à l'écran) : `toVacationDates`.
- **Lazy loading** : `PublicPage` (`/presentation`) n'est pas chargée à la demande. Un visiteur anonyme télécharge toute l'app.
- **Bundle** : `import packageJson from "../package.json"` embarque le fichier entier, scripts et ref Supabase compris. Utiliser `import { version }`.
- **`schoolHolidaysService.ts`** : il parcourt tout l'historique des vacances 100 lignes à la fois, de façon séquentielle, à chaque chargement, avec un cache en mémoire seulement. Le filtrer par plage de dates, le mettre en cache dans `localStorage` et partager la promesse en cours.
- **Calculs sans `useMemo`** : `DashboardStats.tsx:207-226`, `CalendarView.tsx:23-37`, `RentalsPage.tsx:122`. Ils sont relancés à chaque toast, car la valeur de `ToastContext` n'est pas mémoïsée.
- **Calendrier** : le lien Google et le data-URL `.ics` sont reconstruits pour chaque carte, à chaque rendu (`RentalCard.tsx:32-46`).

### PWA-01

**Service worker et manifest** · Effort S

- [x] Corrigé en 0.3.93 : plus de gestionnaire `fetch` (requêtes directes) ; bandeau « Nouvelle version disponible » (`version.json` publié au build, comparé au retour au premier plan, `useAppUpdate` + `AppUpdateBanner`) ; repli `openWindow` si `navigate` échoue ; icônes `any` et `maskable` séparées (nouvelles icônes avec marge), `lang` et `scope` dans le manifest. Non testé sur téléphone.
- **Requêtes** : le handler `fetch` de `sw.js` relaie chaque requête, Supabase comprise. Cela ajoute de la latence, sans apporter de mode hors-ligne. Le supprimer, ou mettre en cache l'app shell.
- **Mises à jour** : pas de flux « nouvelle version disponible » (`skipWaiting` + `clients.claim`, sans rechargement).
- **Clic sur une notification** : `client.navigate` peut échouer sans repli vers `openWindow`.
- **Manifest** : icônes `"any maskable"` combinées (déconseillé), pas de `lang` ni de `scope`.

### A11Y-01

**Accessibilité** · Effort M

- [x] Corrigé en 0.3.82 : tous les points ci-dessous. Non testé avec un vrai lecteur d'écran ; `ErrorModal` garde sa propre implémentation.
- **`Modal`** : pas de piège de focus ni de restauration du focus. L'id `modal-title` est en dur, donc dupliqué quand deux modales sont empilées. Escape ferme toutes les modales d'un coup. Le verrou de scroll est relâché trop tôt.
- **`Combobox`** : les options ne se sélectionnent qu'avec `onMouseDown`. **Impossible de choisir un membre au clavier.** Aucun rôle ARIA.
- **Éléments cliquables uniquement à la souris** : `Card` cliquable (cartes de location) et `CalendarCell` (jours du calendrier desktop).
- **Attributs ARIA manquants** : pas d'`aria-current` sur la navigation, pas d'`aria-pressed` sur les filtres à bascule.
- **Toasts** : les toasts d'erreur sont en `role="status"` au lieu de `role="alert"`, et la zone live n'est montée que lorsqu'un toast existe.

### UX-01

**Pas de bouton de création sur mobile** · Effort S

- [x] Corrigé en 0.3.83 : bouton flottant dans le calendrier sur mobile. _Signalé en août 2026._
- **Constat** : « Nouvelle location » est masqué sur mobile dans le calendrier (`CalendarView.tsx:106`, `hidden sm:flex`). Pour un sub_member, le seul chemin est de toucher un jour du calendrier.
- **Correctif** : bouton flottant (FAB) sur mobile.

### UX-02

**Liste des locations peu lisible quand il y en a beaucoup** · Effort S · _Demande du 10/12/2026_

- [x] Corrigé en 0.3.96 : bouton « Cartes / Tableau » sur la page Locations, choix mémorisé sur l'appareil (`useRentalsViewMode`). Le tableau (`RentalTableRow`) montre avatar, locataire, dates (et dates réelles), nuits, personnes, statut, montant avec son détail (location, électricité), paiement, notes et actions ; une ligne s'ouvre au clic ou au clavier. Débordement sur mobile corrigé (conteneur `relative`, vérifié dans Chrome à 500 px de large). Ajouts du même jour : tri des plus récentes en premier et filtre « Année » (année en cours par défaut).
- **Constat** : la page Locations n'affiche que des cartes, une grille qui devient longue à parcourir avec beaucoup de locations.

### UX-03

**Pas d'aperçu avant de publier dans les Suggestions** · Effort S · _Demande du 10/12/2026_

- [x] Corrigé en 0.3.99 : sélecteur « Écrire / Aperçu » dans `RichTextArea`, avec le même rendu que le message publié (`MarkdownContent`). Il sert dans les trois formulaires des Suggestions et dans l'éditeur de la page publique. Les titres `#`, `##` et `###` sont reconnus (`utils/markdownBlocks.ts`) et proposés dans une liste « Titre » de la barre d'outils, Suggestions comprises. Les extraits des notifications sont sans mise en forme (`markdownToPlainText`).
- **Constat** : la mise en forme (`**gras**`, `## titre`, `- liste`) s'écrit avec des petits caractères. On publiait sans voir le résultat.

### UX-04

**Publier une idée était difficile à trouver** · Effort S · _Demande du 10/12/2026_

- [x] Corrigé en 0.3.101 : bouton « Proposer une idée » en haut de la page Suggestions, formulaire « Nouvelle idée » avec le choix de la catégorie (`SuggestionNewTopicForm`), barre de filtre « Afficher » avec « Toutes » par défaut (`SuggestionCategoryFilter`).
- **Constat** : on ne pouvait publier qu'après avoir choisi une catégorie dans le filtre, via un petit lien « Commencer un nouveau sujet » placé sous la liste.

---

## 🔁 Suivi de l'audit d'août 2026

| Point de l'audit du 31/08/2026                            | Statut au 10/12/2026                                                                   |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| 🔴 Notifications en doublon / garde de soumission         | ✅ **Corrigé** en 0.3.67 (DATA-02 + DATA-03) et 0.3.71 (DATA-06)                       |
| 🔴 Sécuriser `notify-deploy`                              | ✅ **Corrigé** en 0.3.63 → SEC-05                                                      |
| 🟠 `app_updated` absent de `buildPayload`                 | **Fausse alerte** : le `payload` est transmis tel quel, le type contient `app_updated` |
| 🟠 `previousStatus` dans `handleStatusChange`             | ✅ **Corrigé** en 0.3.67 → DATA-03                                                     |
| 🟡 `isLocalEnv()` dupliqué                                | ✅ **Corrigé** en 0.3.71 → FE-08                                                       |
| 🟡 `getRentalDays` dupliqué dans `DashboardStats`         | ✅ **Corrigé**                                                                         |
| 🟡 `topic: "all"` sans filtre `is_allowed`                | ✅ **Corrigé** en 0.3.65 → SEC-06                                                      |
| 🟢 Tests unitaires Vitest                                 | ✅ **En place** depuis 0.3.67 → OPS-01                                                 |
| 🟢 FAB mobile                                             | ✅ **Corrigé** en 0.3.83 → UX-01                                                       |
| Fallback `ownerName: "membre"` dans `rentalActorsService` | **Toujours présent** → NOTIF-02                                                        |

---

## ❓ Décisions métier à trancher

| ID  | Question                                                                                                                                                                                                                                                                                        | Impacte  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| D1  | Deux réservations peuvent-elles se chevaucher (demandes `pending` concurrentes, plusieurs groupes) ? **Tranché le 10/12 : oui, avec un avertissement.**                                                                                                                                         | DATA-09  |
| D2  | Un sub_member ou un owner non-éditeur peut-il déplacer une location **déjà confirmée** ? **Tranché le 10/12 : oui, elle repasse en attente.**                                                                                                                                                   | DATA-10  |
| D3  | Qui peut supprimer une location **payée ou terminée** ? **Tranché le 10/12 : admins et validateurs uniquement ; un membre peut annuler sa demande non payée.**                                                                                                                                  | DATA-08  |
| D4  | Faut-il notifier l'auteur de sa propre action ? Un seul canal par défaut (push **ou** email) ? **Tranché le 10/12 : oui et oui, tous les canaux (« ils n'ont jamais trop de notifs »).**                                                                                                        | NOTIF-02 |
| D5  | Les sub_members doivent-ils voir les coordonnées (email, adresse) des autres membres ? **Tranché le 10/12 : oui, site familial.**                                                                                                                                                               | SEC-09   |
| D7  | Échéancier dont le jour de versement précède le jour de début (ex. annuel, début le 15/03, versement le 1er) : première échéance le 01/04 de la même année, ou le 01/03 de l'année suivante (comportement actuel) ? **Tranché le 10/12 : aucun changement, versements libres (site familial).** | FIN-04   |
| D6  | Un validateur peut-il promouvoir un membre (`sub_member` → `owner`, ou donner le statut Validateur) ? Aujourd'hui oui. **Tranché le 10/12 : non, réservé à l'admin (membres peu à l'aise avec l'informatique).**                                                                                | SEC-04   |

---

## 📓 Journal des évolutions

| Date       | Version | IDs traités                                 | Commit / PR | Notes                                                                                                                                                                                                                                                        |
| ---------- | ------- | ------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-10 | 0.3.115 | DB-01 (nettoyage)                           | _à pousser_ | Suppression des 4 fonctions SQL héritées get*current_member*\*.                                                                                                                                                                                              |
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
