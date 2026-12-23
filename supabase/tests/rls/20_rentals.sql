-- Locations : lecture, création, modification et suppression selon le rôle.
-- Identifiants : voir 10_helpers_and_fixtures.sql (r1 = demande de Sam, r2 = confirmée d'Olivier,
-- r3 = terminée d'Olivier, r4 = confirmée d'Odile).

-- ------------------------------------------------------------
-- Lecture
-- ------------------------------------------------------------

begin;
select tests.logout();
set local role anon;
select tests.check((select count(*) from public.rentals) = 0, 'visiteur : aucune location visible');
rollback;

begin;
select tests.login('attente@test.fr');
set local role authenticated;
select tests.check((select count(*) from public.rentals) = 0, 'membre non autorisé : aucune location visible');
rollback;

begin;
select tests.login('famille@test.fr');
set local role authenticated;
select tests.check((select count(*) from public.rentals) = 4, 'membre Famille & Amis autorisé : voit toutes les locations (calendrier commun)');
rollback;

-- ------------------------------------------------------------
-- Création
-- ------------------------------------------------------------

begin;
select tests.login('famille@test.fr');
set local role authenticated;
select tests.check(
  tests.affected($$ insert into public.rentals (owner_id, sub_member_id, start_date, end_date, guest_count, price, status)
    values ('10000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-0000000000c1', '2026-10-04 10:00+02', '2026-10-11 10:00+02', 2, 70, 'pending') $$) = 1,
  'Famille & Amis : demande en attente au tarif automatique, chez son propriétaire');
select tests.check(
  tests.denied($$ insert into public.rentals (owner_id, sub_member_id, start_date, end_date, guest_count, price, status)
    values ('10000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-0000000000c1', '2026-10-04 10:00+02', '2026-10-11 10:00+02', 2, 0, 'pending') $$),
  'Famille & Amis : tarif différent du tarif automatique refusé');
select tests.check(
  tests.denied($$ insert into public.rentals (owner_id, sub_member_id, start_date, end_date, guest_count, price, status)
    values ('10000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-0000000000c1', '2026-10-04 10:00+02', '2026-10-11 10:00+02', 2, 70, 'confirmed') $$),
  'Famille & Amis : impossible de créer une location déjà confirmée');
select tests.check(
  tests.denied($$ insert into public.rentals (owner_id, sub_member_id, start_date, end_date, guest_count, price, status)
    values ('10000000-0000-0000-0000-0000000000b2', '10000000-0000-0000-0000-0000000000c1', '2026-10-04 10:00+02', '2026-10-11 10:00+02', 2, 70, 'pending') $$),
  'Famille & Amis : impossible de réserver chez un autre propriétaire');
rollback;

begin;
select tests.login('owner@test.fr');
set local role authenticated;
select tests.check(
  tests.affected($$ insert into public.rentals (owner_id, start_date, end_date, guest_count, price, status)
    values ('10000000-0000-0000-0000-0000000000b1', '2026-10-04 10:00+02', '2026-10-11 10:00+02', 2, 70, 'pending') $$) = 1,
  'propriétaire : demande pour lui-même');
select tests.check(
  tests.denied($$ insert into public.rentals (owner_id, start_date, end_date, guest_count, price, status)
    values ('10000000-0000-0000-0000-0000000000b2', '2026-10-04 10:00+02', '2026-10-11 10:00+02', 2, 70, 'pending') $$),
  'propriétaire : impossible de créer une location au nom d''un autre propriétaire');
rollback;

begin;
select tests.login('validateur@test.fr');
set local role authenticated;
select tests.check(
  tests.affected($$ insert into public.rentals (owner_id, start_date, end_date, guest_count, price, status)
    values ('10000000-0000-0000-0000-0000000000b2', '2026-10-04 10:00+02', '2026-10-11 10:00+02', 2, 0, 'confirmed') $$) = 1,
  'validateur : crée une location confirmée, gratuite, pour un autre propriétaire');
rollback;

-- ------------------------------------------------------------
-- Modification
-- ------------------------------------------------------------

begin;
select tests.login('famille@test.fr');
set local role authenticated;
select tests.check(
  tests.denied($$ update public.rentals set status = 'confirmed' where id = '20000000-0000-0000-0000-000000000001' $$),
  'Famille & Amis : impossible de valider sa propre demande');
select tests.check(
  tests.denied($$ update public.rentals set guest_count = 3, price = 105, total_price = 105 where id = '20000000-0000-0000-0000-000000000001' $$),
  'Famille & Amis : modifier le total de sa demande est refusé (AUDIT C1)');
select tests.check(
  tests.affected($$ update public.rentals set guest_count = 3, price = 105 where id = '20000000-0000-0000-0000-000000000001' $$) = 1,
  'Famille & Amis : change le nombre de personnes de sa demande au tarif automatique (AUDIT C1)');
select tests.check(
  tests.affected($$ update public.rentals set notes = 'x' where id = '20000000-0000-0000-0000-000000000004' $$) = 0,
  'Famille & Amis : aucune modification possible sur la location d''un autre');
rollback;

begin;
select tests.login('owner@test.fr');
set local role authenticated;
select tests.check(
  tests.denied($$ update public.rentals set start_date = '2026-08-03 10:00+02', end_date = '2026-08-09 10:00+02', price = 60
    where id = '20000000-0000-0000-0000-000000000002' $$),
  'propriétaire : déplacer une location confirmée sans la remettre en attente est refusé (D2)');
select tests.check(
  tests.affected($$ update public.rentals set start_date = '2026-08-03 10:00+02', end_date = '2026-08-09 10:00+02', price = 60, status = 'pending'
    where id = '20000000-0000-0000-0000-000000000002' $$) = 1,
  'propriétaire : déplacer une location confirmée en la remettant en attente (D2)');
rollback;

begin;
select tests.login('owner@test.fr');
set local role authenticated;
select tests.check(
  tests.denied($$ update public.rentals set is_paid = true where id = '20000000-0000-0000-0000-000000000003' $$),
  'propriétaire non validateur : impossible de marquer une location payée');
select tests.check(
  tests.affected($$ update public.rentals set notes = 'x' where id = '20000000-0000-0000-0000-000000000004' $$) = 0,
  'propriétaire : aucune modification sur la location d''un autre propriétaire');
rollback;

begin;
select tests.login('validateur@test.fr');
set local role authenticated;
select tests.check(
  tests.affected($$ update public.rentals set status = 'confirmed' where id = '20000000-0000-0000-0000-000000000001' $$) = 1,
  'validateur : confirme une demande');
select tests.check(
  tests.affected($$ update public.rentals set is_paid = true where id = '20000000-0000-0000-0000-000000000003' $$) = 1,
  'validateur : marque une location terminée payée');
reset role;
select tests.check(
  (select amount from public.financial_transactions where rental_id = '20000000-0000-0000-0000-000000000003' and voided_at is null) = 70,
  'paiement : le revenu de 70 € est créé dans les Finances (DATA-01)');
rollback;

-- ------------------------------------------------------------
-- Suppression (décision D3)
-- ------------------------------------------------------------

begin;
select tests.login('famille@test.fr');
set local role authenticated;
select tests.check(
  tests.affected($$ delete from public.rentals where id = '20000000-0000-0000-0000-000000000001' $$) = 1,
  'Famille & Amis : annule sa demande non payée');
rollback;

begin;
select tests.login('owner@test.fr');
set local role authenticated;
select tests.check(
  tests.affected($$ delete from public.rentals where id = '20000000-0000-0000-0000-000000000003' $$) = 0,
  'propriétaire : impossible de supprimer une location terminée (D3)');
select tests.check(
  tests.affected($$ delete from public.rentals where id = '20000000-0000-0000-0000-000000000004' $$) = 0,
  'propriétaire : impossible de supprimer la location d''un autre');
select tests.check(
  tests.affected($$ delete from public.rentals where id = '20000000-0000-0000-0000-000000000002' $$) = 1,
  'propriétaire : supprime sa location confirmée non payée');
rollback;

begin;
select tests.login('validateur@test.fr');
set local role authenticated;
select tests.check(
  tests.affected($$ delete from public.rentals where id = '20000000-0000-0000-0000-000000000003' $$) = 1,
  'validateur : supprime une location terminée (D3)');
rollback;

-- ------------------------------------------------------------
-- File des notifications (NOTIF-01)
-- ------------------------------------------------------------

begin;
select tests.login('validateur@test.fr');
set local role authenticated;
select tests.affected($$ update public.rentals set status = 'confirmed' where id = '20000000-0000-0000-0000-000000000001' $$);
select tests.check(
  tests.denied($$ select * from public.notification_outbox $$),
  'file des notifications : illisible pour un membre, même validateur');
select tests.check(
  tests.denied($$ select public.claim_notification_outbox(10) $$),
  'file des notifications : réservation impossible pour un membre');
reset role;
select tests.check(
  (select count(*) from public.notification_outbox
   where event_type = 'rental_status_changed' and previous_status = 'pending' and rental->>'status' = 'confirmed'
     and actor_auth_user_id = '00000000-0000-0000-0000-0000000000e1') = 1,
  'file des notifications : la validation est enregistrée avec son auteur');
rollback;
