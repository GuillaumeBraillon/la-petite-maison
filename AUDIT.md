# Audit : La Petite Maison

Audit du 23 décembre 2026, version 0.3.124 (commit `850e6ffe`). Il reprend les points encore ouverts de l'audit d'août (supprimé, conservé dans l'historique git) et de [ROADMAP.md](ROADMAP.md).

> **Suivi (23/12/2026) :** C1 et I1 corrigés en 0.3.125, I3 et I4 en 0.3.126, I7, I8 et I11 en 0.3.129, M1 à M10 en 0.3.131, M11 à M15 en 0.3.132, I10 en 0.3.130, I2 et I9 en 0.3.128 (migration `20261223180000` appliquée), I6 et I12 en 0.3.127 (I6 : fonction `inactive-login-reminder` déployée ; I12 : les tests RLS restent séparés de la CI). La migration `20261223120000` est appliquée à la production ; elle verrouille aussi dans la base les locations terminées ou payées (D8) et vide le total périmé quand un non-validateur change un séjour. Les descriptions ci-dessous datent d'avant les corrections. Le refus décrit en C1 a été confirmé par les tests RLS, lancés depuis (83 vérifications réussies).

Effort : **S** = moins d'une demi-journée, **M** = 1 à 2 jours, **L** = plus.

## 1. Résumé

Base saine : droits vérifiés par la base, aucun secret trouvé dans git, 448 tests réussis.
**Pas encore prête sans réserve** : un propriétaire non validateur ou un membre « Famille & Amis » ne peut pas changer les dates ou le nombre de personnes de sa demande (C1).
Deuxième priorité : l'électricité peut manquer dans le montant dû et les Finances (I1).
Aucune faille ouverte à un visiteur non connecté n'a été trouvée.

## 2. État des fonctionnalités

| Fonctionnalité                                                      | État                                                                                                                     |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Connexion, autorisation des comptes, rôles                          | Terminé (défauts I2, I8)                                                                                                 |
| Locations, calendrier, tableau de bord                              | Terminé, sauf la modification par un non-validateur (C1)                                                                 |
| Finances : mouvements, catégories, échéanciers                      | Terminé (défauts I1, I3, I4)                                                                                             |
| Suggestions, page publique, nouveautés, mise à jour de l'app        | Terminé (défaut I11 sur les photos)                                                                                      |
| Notifications push et email                                         | Fonctionnent, envoyées par le navigateur                                                                                 |
| Notifications envoyées par le serveur (NOTIF-01)                    | **En cours** : envoi prêt (0.3.135), « à blanc » par défaut                                                              |
| CSP bloquante (SEC-02)                                              | Terminé en 0.3.130                                                                                                       |
| Relances des membres inactifs                                       | En service (défaut I6)                                                                                                   |
| Occupants nominatifs, images dans les suggestions, assistant d'aide | **Pas commencé** : documents de conception seulement                                                                     |
| Relevés électriques début / fin                                     | **Abandonné** : encore décrits dans [copilot-instructions.md:205](.github/copilot-instructions.md#L205), absents du code |

### Vérifications lancées

| Commande                      | Résultat                                                                                                                            |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `tsc`, `lint`, `format:check` | OK, 0 avertissement                                                                                                                 |
| `npm test`                    | OK : 33 fichiers, 448 tests                                                                                                         |
| `vite build` (hors du dépôt)  | OK, avec un avertissement : fichier principal de 621 ko (177 ko compressé)                                                          |
| `npm audit`                   | 23 alertes, dont 4 critiques, presque toutes dans les outils de développement. En production : 1 haute (`ws`, dépendance indirecte) |
| `npm run test:rls`            | **Non lancé** : il crée une base Postgres jetable, ce que la consigne excluait                                                      |

C1, I1, une partie de I3, M1 et M2 ont été reproduits avec des tests temporaires, dans une copie du code. Les règles SQL ont été lues dans `schema.sql`, pas exécutées.

## 3. Points forts

- La sécurité par ligne (RLS) est active sur toutes les tables et suit les mêmes règles que l'interface.
- Chaque Edge Function authentifie son appelant. Les secrets sont comparés en temps constant et les destinataires sont limités aux membres.
- Les montants sont calculés en centimes, et un paiement est annulé plutôt qu'effacé.
- Le changement de statut est conditionnel : deux personnes ne peuvent pas s'écraser sans le voir.
- Le code est bien découpé : conversions centralisées, aucun `any`, aucune dépendance inutilisée repérée.
- Les notifications du serveur et du navigateur sont comparées au caractère près par des tests.
- Un Supabase local avec données fictives permet d'essayer sans toucher à la production.

## 4. Constats

### Critique

#### ✅ C1. Un non-validateur ne peut pas modifier sa demande · S

- **Où** : [RentalForm.tsx:128-141](src/components/rentals/RentalForm.tsx#L128-L141), [useRentalModals.ts:118-131](src/hooks/useRentalModals.ts#L118-L131), [schema.sql:640-665](supabase/schema.sql#L640-L665)
- **Problème** : changer une date ou le nombre de personnes recalcule `totalPrice`, qui part avec la modification. La règle SQL `restricted_rental_update_is_safe` exige que ce total ne change pas. À la création, le total est bien retiré ([useRentalModals.ts:147-156](src/hooks/useRentalModals.ts#L147-L156)), mais pas à la modification.
- **Reproduit** : passer de 1 à 2 personnes envoie `{"guestCount":2,"price":70,"totalPrice":70}`. Modifier seulement les notes fonctionne.
- **Conséquence** : la base refuse et le membre voit une erreur technique. Il doit annuler sa demande et la refaire, ou passer par un validateur. Seule exception : une location dont le total est déjà enregistré.
- **Aussi** : le formulaire laisse ces membres remplir l'électricité et les dates réelles, refusées de la même façon ([RentalPostStaySection.tsx:57](src/components/rentals/RentalPostStaySection.tsx#L57), [ligne 111](src/components/rentals/RentalPostStaySection.tsx#L111)). Sur une location terminée sans dates réelles, même une simple note échoue, car le formulaire les remplit seul.
- **Correction** : dans `handleSubmit`, conserver les valeurs d'origine de ces champs, et désactiver leur saisie.

```ts
const allowedValues = actions.canEditStatus
  ? values
  : {
      ...values,
      electricityCost: editing.electricityCost,
      totalPrice: editing.totalPrice,
      actualStartDate: editing.actualStartDate,
      actualEndDate: editing.actualEndDate,
    };
```

Utiliser ensuite `allowedValues` à la place de `values`. Ajouter un test du formulaire jusqu'à l'envoi, et un scénario RLS avec `total_price` : aucun test ne couvre ce cas.

### Important

#### ✅ I1. Le total reste figé : l'électricité peut manquer dans les comptes · S

- **Où** : [RentalForm.tsx:87](src/components/rentals/RentalForm.tsx#L87), [schema.sql:773-775](supabase/schema.sql#L773-L775)
- **Problème** : tout total déjà enregistré est traité comme saisi à la main. Or une location créée par un validateur enregistre un total dès qu'une date ou le nombre de personnes change.
- **Reproduit** : location à 35 €, total enregistré 35 €. Ajouter 20 € d'électricité n'envoie que `{"electricityCost":20}` ; le total reste à 35 € au lieu de 55 €.
- **Conséquence** : montant réclamé, email de clôture et revenus trop bas. Le formulaire affiche le bon calcul à côté, avec un bouton « Réinitialiser », mais rien n'alerte.
- **Correction** : ne verrouiller le total que s'il diffère vraiment du calcul.

```ts
const [isTotalLocked, setIsTotalLocked] = useState(() => {
  if (initialValues?.totalPrice === undefined) return false;
  const computed = computeRentalTotal(initialValues.price ?? 0, initialValues.electricityCost);
  return toCents(initialValues.totalPrice) !== toCents(computed);
});
```

Contrôler ensuite les locations terminées dont le total diffère de « tarif + électricité ».

#### ✅ I2. Autoriser un membre perd les autres modifications du formulaire · S

- **Où** : [MembersPage.tsx:321-342](src/pages/MembersPage.tsx#L321-L342)
- **Problème** : cocher « Accès autorisé » enregistre seulement l'accès, le libellé, le prénom et le nom, puis ferme la fenêtre. Le rôle, le propriétaire parent, l'email, l'adresse et le statut Validateur modifiés juste avant sont perdus.
- **Conséquence** : un nouveau membre peut rester sans propriétaire parent et ne rien pouvoir réserver, alors que son email de bienvenue cite ce propriétaire.
- **Correction** : pour une autorisation, envoyer toutes les valeurs du formulaire, avec les mêmes règles que `handleSubmit` de [MemberForm.tsx:94-105](src/components/members/MemberForm.tsx#L94-L105).

#### ✅ I3. Catégorie désactivée : mouvement impossible à supprimer, ou reclassé sans prévenir · S

- **Où** : [schema.sql:1652-1658](supabase/schema.sql#L1652-L1658), [apiCrud.ts:253](src/services/apiCrud.ts#L253), [FinancialsPage.tsx:129](src/pages/FinancialsPage.tsx#L129), [FinancialTransactionModal.tsx:74-77](src/components/finances/FinancialTransactionModal.tsx#L74-L77)
- **Problème** : la règle SQL exige une catégorie active, même pour annuler un mouvement. Dans la fenêtre de modification, la catégorie désactivée n'est pas proposée et la première catégorie active la remplace.
- **Reproduit** : pour la fenêtre, enregistrer sans rien toucher change la catégorie.
- **Conséquence** : suppression refusée, et historique comptable faussé en corrigeant une simple description.
- **Correction** : autoriser l'annulation dans la règle SQL (`voided_at is not null or …`). Garder la catégorie actuelle dans la liste de la fenêtre et l'accepter en base si elle n'a pas changé.

#### ✅ I4. Propriétaire dont l'accès est retiré : ses données se bloquent · M

- **Où** : [schema.sql:898-906](supabase/schema.sql#L898-L906), [schema.sql:1518](supabase/schema.sql#L1518), [schema.sql:1731-1733](supabase/schema.sql#L1731-L1733), [apiCrud.ts:320](src/services/apiCrud.ts#L320)
- **Problème** : les règles exigent un propriétaire encore autorisé, même pour arrêter ou nettoyer.
- **Conséquence**, dès qu'un propriétaire est désactivé ou change de rôle :
  - son échéancier ne peut plus être arrêté et continue d'attendre des versements ;
  - ses mouvements manuels ne peuvent plus être corrigés ni annulés ;
  - ses locations déjà payées une fois ne peuvent plus être supprimées : la suppression détache les paiements et déclenche « Le propriétaire sélectionné n'est pas autorisé ».
- **Correction** : ne contrôler le propriétaire qu'à la création ou quand il change (`tg_op = 'INSERT' or new.owner_id is distinct from old.owner_id`), et autoriser l'arrêt (`is_active = false or …`). Ajouter les scénarios aux tests RLS.

#### I5. Les notifications partent du navigateur, avec un contenu libre · L

- **Où** : [emailNotifications.ts:28-31](src/services/emailNotifications.ts#L28-L31), [send-email/index.ts:166-172](supabase/functions/send-email/index.ts#L166-L172), [send-push/index.ts:207-221](supabase/functions/send-push/index.ts#L207-L221)
- **Origine** : ROADMAP (NOTIF-01, reste de SEC-01 et SEC-06) et audit d'août (requêtes en double)
- **Problème** : si l'onglet se ferme juste après « Enregistrer », les messages sont perdus. Tout membre autorisé peut aussi envoyer à d'autres membres un email au HTML libre, signé « La Petite Maison ». Enfin, les destinataires sont recherchés deux fois par action, pour le push puis pour l'email ([emailNotifications.ts:41-42](src/services/emailNotifications.ts#L41-L42), [rentalNotifications.ts:440-441](src/services/rentalNotifications.ts#L440-L441)).
- **Conséquence** : une demande peut rester invisible des validateurs, et un compte membre piraté permettrait un hameçonnage crédible.
- **Avancement** : l'envoi par le serveur est prêt en 0.3.135, à blanc par défaut. Restent l'essai en mode test et la bascule ; le problème demeure jusque-là.
- **Correction** : terminer NOTIF-01, déjà bien avancé. Inutile d'optimiser le code du navigateur d'ici là.

#### ✅ I6. Les relances ignorent le refus des emails et ne s'arrêtent jamais · S

- **Où** : [inactive-login-reminder/index.ts:254-270](supabase/functions/inactive-login-reminder/index.ts#L254-L270), [ligne 192](supabase/functions/inactive-login-reminder/index.ts#L192)
- **Problème** : la fonction ne lit pas `email_notifications_enabled` et envoie par `directEmails`, qui contourne ce réglage. Après 30 jours d'absence, la relance part chaque semaine sans limite, sans lien pour l'arrêter.
- **Conséquence** : un membre qui a coupé les emails en reçoit quand même. Ses signalements en spam peuvent gêner la réception de tous les emails de l'app.
- **Correction** : ajouter `.eq("email_notifications_enabled", true)` et arrêter après quelques relances. Corriger en même temps les accents manquants (« oublie », « Reinitialiser », lignes 108 à 153).

#### ✅ I7. Appareil partagé : les notifications restent liées à l'ancien compte · S

- **Où** : [authService.ts:3-5](src/services/authService.ts#L3-L5), [pushNotifications.ts:97-113](src/services/pushNotifications.ts#L97-L113), [schema.sql:1566](supabase/schema.sql#L1566)
- **Problème** : la déconnexion garde l'abonnement push. La personne suivante réutilise la même adresse d'abonnement, dont la ligne appartient à l'ancien compte : la base refuse.
- **Conséquence** : sur une tablette familiale, l'ancien compte continue de recevoir ses messages et le nouveau ne peut pas activer les siens.
- **Correction** : appeler `unsubscribeFromPush` avant `signOut`, sans bloquer la déconnexion en cas d'échec. Si l'enregistrement est refusé, recréer l'abonnement du navigateur et réessayer.

#### ✅ I8. Une panne réseau s'affiche comme un accès non autorisé · S

- **Où** : [useAuthorization.ts:205-216](src/hooks/useAuthorization.ts#L205-L216), [App.tsx:53-55](src/App.tsx#L53-L55), [AppShell.tsx:116](src/components/app/AppShell.tsx#L116)
- **Problème** : une erreur pendant la vérification met l'accès à `false`, sans nouvel essai. Le vrai message n'est pas visible, car la fenêtre d'erreur n'existe que dans l'app ouverte.
- **Conséquence** : avec un mauvais réseau, un membre déjà autorisé lit « Un administrateur doit maintenant autoriser votre accès ».
- **Correction** : distinguer « erreur » de « refusé » et afficher un écran « Connexion impossible » avec « Réessayer ».

#### ✅ I9. Une majuscule dans l'email d'un membre empêche l'envoi de ses emails · S

- **Où** : [apiMappers.ts:88-90](src/services/apiMappers.ts#L88-L90), [send-email/index.ts:199](supabase/functions/send-email/index.ts#L199)
- **Problème** : l'email saisi garde ses majuscules, mais `send-email` cherche en minuscules avec une comparaison exacte. Elle répond « 200, 0 envoyé ».
- **Conséquence** : un membre créé avec `Nicole@…` ne reçoit pas son email de bienvenue, sans aucune alerte. Sa première connexion corrige l'adresse.
- **Correction** : mettre l'email en minuscules dans `mapMemberToDb` et corriger les lignes existantes.

#### ✅ I10. La CSP observe mais ne bloque rien · S

- **Où** : [vercel.json:8](vercel.json#L8). **Origine** : ROADMAP (SEC-02)
- **Conséquence** : la protection contre un script injecté n'est pas active. Le risque est limité, car le code n'insère jamais de HTML brut.
- **Correction** : relire les journaux depuis le 10 décembre puis, s'ils sont propres, renommer l'en-tête en `Content-Security-Policy`.

#### ✅ I11. Page publique : une photo se supprime en un geste, sans confirmation · S

- **Où** : [PublicPageImageGrid.tsx:56-64](src/components/publicPage/PublicPageImageGrid.tsx#L56-L64)
- **Problème** : le bouton est transparent hors survol, donc invisible au doigt mais actif. Il n'y a pas de confirmation, contrairement à la règle du projet, et un échec n'affiche rien.
- **Conséquence** : sur téléphone, toucher le coin d'une photo peut la supprimer définitivement.
- **Correction** : bouton toujours visible, `ConfirmDialog`, et message en cas d'échec.

#### ✅ I12. Des contrôles automatiques peuvent rester verts malgré un échec · S

- **Où** : [inactive-login-reminder.yml:69](.github/workflows/inactive-login-reminder.yml#L69), [ci.yml:76](.github/workflows/ci.yml#L76), [ci.yml:18-27](.github/workflows/ci.yml#L18-L27), [rls-tests.yml:5](.github/workflows/rls-tests.yml#L5)
- **Problème** : deux appels `curl` n'ont pas `--fail-with-body`, donc une erreur 401 ou 500 passe pour un succès. La CI ne lance pas `vite build`, et un échec des tests RLS ne bloque rien.
- **Conséquence** : les relances peuvent s'arrêter sans que personne ne le voie.
- **Correction** : ajouter l'option, comme dans [notification-outbox.yml:36](.github/workflows/notification-outbox.yml#L36). Renvoyer aussi une erreur si toutes les relances échouent. Ajouter `npm run build` à la CI.

### Mineur

| N°     | Emplacement                                                                                                                                                                                                                    | Problème et conséquence                                                                                                         | Correction                                                                 | Effort |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------ |
| ✅ M1  | [LoginView.tsx](src/components/Auth/LoginView.tsx) (`setSignupCompleted(true)` avant `onSignUp`)                                                                                                                               | Si l'inscription échoue, le formulaire disparaît quand même (reproduit)                                                         | Le masquer seulement après un succès                                       | S      |
| ✅ M2  | [OwnerContributionScheduleModal.tsx](src/components/finances/OwnerContributionScheduleModal.tsx) (`useEffect` dépendant de `owners`)                                                                                           | Un rechargement des membres pendant la saisie efface le formulaire (reproduit)                                                  | Initialiser seulement à l'ouverture                                        | S      |
| ✅ M3  | [useAppData.ts:41-57](src/hooks/useAppData.ts#L41-L57), [useAuthSession.ts:49-59](src/hooks/useAuthSession.ts#L49-L59)                                                                                                         | Chaque nouvelle session reçue recharge membres et locations ; `last_login` peut être écrit deux fois au démarrage               | Dépendre de l'identifiant du compte, pas de l'objet session                | S      |
| ✅ M4  | [MembersPage.tsx:127](src/pages/MembersPage.tsx#L127), [SuggestionsPage.tsx:48](src/pages/SuggestionsPage.tsx#L48), [useAuthSession.ts:43](src/hooks/useAuthSession.ts#L43)                                                    | Les erreurs Supabase ne sont pas des `Error` : le détail est perdu, ou « [object Object] » s'affiche                            | Utiliser `buildAppError` partout                                           | S      |
| ✅ M5  | [LoginScreen.tsx:62](src/components/Auth/LoginScreen.tsx#L62), [ResetPasswordView.tsx:41](src/components/Auth/ResetPasswordView.tsx#L41), [useAuthSession.ts:12](src/hooks/useAuthSession.ts#L12)                              | Tutoiement (« Verifie ton email », « Choisis », « Demande ») alors que l'app vouvoie                                            | Passer au vouvoiement                                                      | S      |
| ✅ M6  | [LoginScreen.tsx:71](src/components/Auth/LoginScreen.tsx#L71), [DashboardStats.tsx:278-293](src/components/dashboard/DashboardStats.tsx#L278-L293), [emailTemplates.ts:276](supabase/functions/_shared/emailTemplates.ts#L276) | Accents manquants (« sejour », « Cout electrique ») ; erreurs de connexion affichées en anglais                                 | Corriger et traduire les erreurs courantes                                 | S      |
| ✅ M7  | [RentalForm.tsx:276-293](src/components/rentals/RentalForm.tsx#L276-L293)                                                                                                                                                      | Les champs de date ont pour libellé la date elle-même, sans « Arrivée » ni « Départ ». Vider une date lève une erreur invisible | Libellés fixes ; ignorer une valeur vide                                   | S      |
| ✅ M8  | [RentalForm.tsx:420-423](src/components/rentals/RentalForm.tsx#L420-L423)                                                                                                                                                      | « Votre demande sera soumise… En attente » s'affiche aussi en modification                                                      | Réserver ce message à la création                                          | S      |
| ✅ M9  | [DashboardStats.tsx](src/components/dashboard/DashboardStats.tsx) (`rentalsThisYear`), [RentalsPage.tsx](src/pages/RentalsPage.tsx) (`setYearFilter("all")`)                                                                   | Les compteurs portent sur l'année, mais le clic ouvre toutes les années : les nombres peuvent différer                          | Transmettre l'année                                                        | S      |
| ✅ M10 | [useRentalModals.ts:284](src/hooks/useRentalModals.ts#L284)                                                                                                                                                                    | « Payé le… » reste dans les notes après annulation du paiement                                                                  | Retirer cette ligne à l'annulation                                         | S      |
| ✅ M11 | [MemberForm.tsx:184-198](src/components/members/MemberForm.tsx#L184-L198), [schema.sql:1033](supabase/schema.sql#L1033)                                                                                                        | Un membre « Famille & Amis » sans propriétaire parent est accepté, mais ne peut rien réserver. Origine : audit d'août           | Champ obligatoire avant autorisation                                       | S      |
| ✅ M12 | [apiCrud.ts:314](src/services/apiCrud.ts#L314), [apiCrud.ts:413](src/services/apiCrud.ts#L413)                                                                                                                                 | Une suppression refusée par la base est annoncée comme réussie                                                                  | Vérifier la ligne supprimée, comme pour les locations                      | S      |
| ✅ M13 | [useUserNotifications.ts:53](src/hooks/useUserNotifications.ts#L53), [ligne 256](src/hooks/useUserNotifications.ts#L256)                                                                                                       | Le nombre de non-lues est calculé sur les 8 dernières seulement                                                                 | Compter en base                                                            | S      |
| ✅ M14 | [apiCrud.ts:81](src/services/apiCrud.ts#L81), [api.ts:59](src/services/api.ts#L59), [useAuthorization.ts:123](src/hooks/useAuthorization.ts#L123)                                                                              | `ilike` traite le `_` d'un email comme un joker : confusion possible, très rare                                                 | Après I9, utiliser `eq`                                                    | S      |
| ✅ M15 | [MembersPage.tsx:229](src/pages/MembersPage.tsx#L229)                                                                                                                                                                          | Le compteur ne suit pas la liste filtrée                                                                                        | Compter les membres affichés                                               | S      |
| M16    | [send-push/index.ts:226-279](supabase/functions/send-push/index.ts#L226-L279)                                                                                                                                                  | Ancienne construction des messages, sans appel trouvé dans le dépôt                                                             | La supprimer avec NOTIF-01                                                 | S      |
| ✅ M17 | [README.md:318-329](README.md#L318-L329), [README.md:468](README.md#L468)                                                                                                                                                      | Défauts déjà corrigés encore annoncés, type de montant inexact, secret `NOTIFICATION_OUTBOX_SECRET` absent                      | Mettre à jour                                                              | S      |
| ✅ M18 | [copilot-instructions.md:205](.github/copilot-instructions.md#L205), [ligne 461](.github/copilot-instructions.md#L461)                                                                                                         | Types, tables et écrans qui n'existent plus, dans un document présenté comme la référence                                       | Renvoyer vers `types.ts` et `schema.sql`                                   | S      |
| ✅ M19 | [README.md:39](README.md#L39)                                                                                                                                                                                                  | Le calcul du taux d'occupation n'est pas expliqué (confirmées + terminées). Origine : audit d'août                              | Ajouter une phrase                                                         | S      |
| ✅ M20 | [package.json](package.json)                                                                                                                                                                                                   | Alertes de sécurité et versions majeures en retard, surtout dans les outils                                                     | `npm audit fix`, puis Vite et Vitest à part                                | M      |
| M21    | `token.md:5` (local, ignoré par git)                                                                                                                                                                                           | Jeton d'accès Supabase probable, en clair sur le disque                                                                         | Le ranger dans un gestionnaire de mots de passe, puis supprimer le fichier | S      |

**Performance** : rien d'urgent. Le fichier principal pourrait être réduit en chargeant d'autres pages à la demande, comme pour Finances.

## 5. À vérifier

- **Emails dans les journaux GitHub** (vérifié le 23/12/2026) : le dépôt est **public**, donc ses journaux Actions aussi. Aucune adresse dans les 90 journaux de relance lisibles depuis septembre. Corrigé en 0.3.127 : la fonction déployée ne renvoie plus que des identifiants.
- **Notifications en temps réel** : [useUserNotifications.ts:134-148](src/hooks/useUserNotifications.ts#L134-L148) écoute `user_notifications`, mais `schema.sql` n'ajoute cette table à aucune publication. À contrôler dans Supabase.
- **Locations dont le total est déjà faux** à cause de I1 : une lecture en production suffit.
- **Lien de réinitialisation des relances** : sa durée en production n'est pas dans le dépôt. S'il expire en une heure, il sera souvent périmé à la lecture.
- **Annonce de mise à jour** : `notify-deploy` part dès que les tests passent, donc peut-être avant la mise en ligne par Vercel ([ci.yml:29-31](.github/workflows/ci.yml#L29-L31)).
- **Sauvegardes de la base** : la documentation n'en parle pas. Vérifier qu'elles existent et qu'on sait les restaurer.
- **Tests RLS** : à lancer avec `npm run test:rls` avant toute correction SQL.

## 6. Plan d'action

1. ✅ **C1** : fait en 0.3.125.
2. ✅ **I1** : corrigé en 0.3.125. Reste à contrôler les locations existantes (S).
3. ✅ **I2 et I9** : corrigés en 0.3.128. Migration des adresses appliquée.
4. ✅ **I11** : corrigé en 0.3.129.
5. ✅ **I6 et I12** : corrigés en 0.3.127. Fonction de relance déployée.
6. ✅ **I3, I4 et DATA-13** : fait en 0.3.126, migration appliquée.
7. ✅ **I7 et I8** : corrigés en 0.3.129.
8. ✅ **I10** : CSP bloquante en 0.3.130.
9. **I5** : terminer l'envoi des notifications par le serveur (L). Envoi prêt en 0.3.135, à blanc par défaut ; restent l'essai et la bascule.
10. **Mineurs** : ✅ textes et formulaires (M1 à M10) corrigés en 0.3.131 ; ✅ M11 à M15 en 0.3.132. ✅ M17 à M19 en 0.3.133, ainsi que les correctifs compatibles de M20. M20 terminé en 0.3.134 (Vite 8, Vitest 5, jsdom 31). Restent M16 (avec NOTIF-01) et M21.

## 7. Décisions à conserver

| Sujet                    | Décision                                                                    |
| ------------------------ | --------------------------------------------------------------------------- |
| D1                       | Deux réservations peuvent se chevaucher, avec un avertissement              |
| D2                       | Déplacer une location confirmée la repasse en attente                       |
| D3                       | Seuls admins et validateurs suppriment une location payée ou terminée       |
| D4                       | L'auteur d'une action est aussi notifié, sur tous les canaux                |
| D5                       | Les membres voient les coordonnées des autres                               |
| D6                       | Le rôle et le statut Validateur sont réservés à l'admin                     |
| D7                       | Première échéance inchangée, versements libres                              |
| D8                       | Un non-validateur ne modifie que les notes d'une location terminée ou payée |
| Récapitulatif de clôture | Envoyé à tous les propriétaires et validateurs                              |
| Nouveautés               | Mémorisées par appareil : elles peuvent réapparaître sur un autre           |
| Versions techniques      | Aucune notification envoyée                                                 |
| Préproduction            | Pas d'environnement dédié : Supabase local, et Vercel attend les tests      |
| CSP                      | L'hôte Home Assistant reste autorisé pour une photo de profil               |
