-- Migration 20261223120000 : locations terminées ou payées (D8), total périmé (DATA-13),
-- catégorie désactivée (AUDIT I3) et propriétaire dont l'accès est retiré (AUDIT I4).

-- ------------------------------------------------------------
-- Locations terminées ou payées (D8)
-- ------------------------------------------------------------

begin;
update public.rentals set is_paid = true where id = '20000000-0000-0000-0000-000000000002';
select tests.login('owner@test.fr');
set local role authenticated;
select tests.check(
  tests.denied($$ update public.rentals set guest_count = 3, price = 105 where id = '20000000-0000-0000-0000-000000000003' $$),
  'propriétaire : changer le séjour d''une location terminée est refusé (D8)');
select tests.check(
  tests.denied($$ update public.rentals set guest_count = 3, price = 105 where id = '20000000-0000-0000-0000-000000000002' $$),
  'propriétaire : changer le séjour d''une location payée est refusé (D8)');
select tests.check(
  tests.affected($$ update public.rentals set notes = 'Merci' where id in ('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003') $$) = 2,
  'propriétaire : les notes d''une location terminée ou payée restent modifiables (D8)');
rollback;

-- ------------------------------------------------------------
-- Total déjà enregistré (DATA-13)
-- ------------------------------------------------------------

begin;
update public.rentals set total_price = 70 where id in ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002');
select tests.login('famille@test.fr');
set local role authenticated;
select tests.affected($$ update public.rentals set notes = 'x' where id = '20000000-0000-0000-0000-000000000001' $$);
select tests.check(
  (select total_price from public.rentals where id = '20000000-0000-0000-0000-000000000001') = 70,
  'Famille & Amis : modifier les notes garde le total');
select tests.check(
  tests.affected($$ update public.rentals set guest_count = 3, price = 105 where id = '20000000-0000-0000-0000-000000000001' $$) = 1,
  'Famille & Amis : change son séjour même si un total est déjà enregistré');
select tests.check(
  (select total_price is null and price = 105 from public.rentals where id = '20000000-0000-0000-0000-000000000001'),
  'le total périmé est vidé quand un non-validateur change le séjour');
rollback;

begin;
update public.rentals set total_price = 60 where id = '20000000-0000-0000-0000-000000000002';
select tests.login('validateur@test.fr');
set local role authenticated;
select tests.affected($$ update public.rentals set guest_count = 3 where id = '20000000-0000-0000-0000-000000000002' $$);
select tests.check(
  (select total_price from public.rentals where id = '20000000-0000-0000-0000-000000000002') = 60,
  'validateur : le total n''est jamais vidé automatiquement');
rollback;

-- ------------------------------------------------------------
-- Catégorie désactivée (I3)
-- ------------------------------------------------------------

begin;
insert into public.financial_categories (id, transaction_type, name, is_active) values
  ('30000000-0000-0000-0000-000000000004', 'expense', 'Ancienne', false);
insert into public.financial_transactions (id, transaction_type, amount, transaction_date, category_id, description) values
  ('40000000-0000-0000-0000-000000000001', 'expense', 50, '2026-05-01', '30000000-0000-0000-0000-000000000004', 'Ancien achat'),
  ('40000000-0000-0000-0000-000000000002', 'expense', 80, '2026-05-02', '30000000-0000-0000-0000-000000000003', 'Volet');
select tests.login('validateur@test.fr');
set local role authenticated;
select tests.check(
  tests.affected($$ update public.financial_transactions set description = 'Corrigé', category_id = '30000000-0000-0000-0000-000000000004'
    where id = '40000000-0000-0000-0000-000000000001' $$) = 1,
  'validateur : corrige un mouvement en gardant sa catégorie désactivée (I3)');
select tests.check(
  tests.affected($$ update public.financial_transactions set voided_at = now() where id = '40000000-0000-0000-0000-000000000001' $$) = 1,
  'validateur : supprime un mouvement dont la catégorie est désactivée (I3)');
select tests.check(
  tests.denied($$ update public.financial_transactions set category_id = '30000000-0000-0000-0000-000000000004'
    where id = '40000000-0000-0000-0000-000000000002' $$),
  'validateur : impossible de choisir une catégorie désactivée');
select tests.check(
  tests.denied($$ update public.financial_transactions set transaction_type = 'income' where id = '40000000-0000-0000-0000-000000000002' $$),
  'validateur : le type du mouvement doit correspondre à sa catégorie');
select tests.check(
  tests.denied($$ insert into public.financial_transactions (transaction_type, amount, transaction_date, category_id, source, recorded_by_member_id)
    values ('expense', 10, '2026-07-01', '30000000-0000-0000-0000-000000000004', 'manual', '10000000-0000-0000-0000-0000000000e1') $$),
  'validateur : pas de nouveau mouvement dans une catégorie désactivée');
rollback;

-- ------------------------------------------------------------
-- Propriétaire dont l'accès est retiré (I4)
-- ------------------------------------------------------------

begin;
insert into public.owner_contribution_schedules (id, owner_id, amount, frequency, start_date, end_date, payment_day) values
  ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000b1', 50, 'monthly', '2026-01-01', '2026-12-31', 5);
insert into public.financial_transactions (id, transaction_type, amount, transaction_date, category_id, description, owner_id) values
  ('40000000-0000-0000-0000-000000000003', 'expense', 80, '2026-05-02', '30000000-0000-0000-0000-000000000003', 'Volet', '10000000-0000-0000-0000-0000000000b1'),
  ('40000000-0000-0000-0000-000000000004', 'expense', 90, '2026-05-02', '30000000-0000-0000-0000-000000000003', 'Porte', null);
update public.rentals set is_paid = true where id = '20000000-0000-0000-0000-000000000003';
update public.members set is_allowed = false where id = '10000000-0000-0000-0000-0000000000b1';
select tests.login('validateur@test.fr');
set local role authenticated;
select tests.check(
  tests.affected($$ update public.financial_transactions set description = 'Corrigé', owner_id = '10000000-0000-0000-0000-0000000000b1'
    where id = '40000000-0000-0000-0000-000000000003' $$) = 1,
  'validateur : corrige un mouvement d''un propriétaire révoqué (I4)');
select tests.check(
  tests.affected($$ update public.financial_transactions set voided_at = now() where id = '40000000-0000-0000-0000-000000000003' $$) = 1,
  'validateur : supprime un mouvement d''un propriétaire révoqué (I4)');
select tests.check(
  tests.denied($$ update public.financial_transactions set owner_id = '10000000-0000-0000-0000-0000000000b1' where id = '40000000-0000-0000-0000-000000000004' $$),
  'validateur : impossible de rattacher un mouvement à un propriétaire révoqué');
select tests.check(
  tests.denied($$ update public.owner_contribution_schedules set amount = 60 where id = '50000000-0000-0000-0000-000000000001' $$),
  'validateur : l''échéancier actif d''un propriétaire révoqué ne se modifie pas');
select tests.check(
  tests.affected($$ update public.owner_contribution_schedules set is_active = false where id = '50000000-0000-0000-0000-000000000001' $$) = 1,
  'validateur : arrête l''échéancier d''un propriétaire révoqué (I4)');
select tests.check(
  tests.denied($$ update public.owner_contribution_schedules set is_active = true where id = '50000000-0000-0000-0000-000000000001' $$),
  'validateur : ne réactive pas l''échéancier d''un propriétaire révoqué');
select tests.check(
  tests.affected($$ delete from public.rentals where id = '20000000-0000-0000-0000-000000000003' $$) = 1,
  'validateur : supprime la location payée d''un propriétaire révoqué (I4)');
reset role;
select tests.check(
  (select count(*) from public.financial_transactions
   where source = 'rental' and rental_id is null and voided_at is not null and owner_id = '10000000-0000-0000-0000-0000000000b1') = 1,
  'le paiement de la location supprimée est annulé et gardé dans l''historique');
rollback;
