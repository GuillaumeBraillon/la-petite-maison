-- Finances (lecture réservée aux propriétaires et admins, saisie aux validateurs, catégories
-- système protégées : FIN-01) et fonctions sensibles fermées aux visiteurs (SEC-09).

begin;
select tests.login('famille@test.fr');
set local role authenticated;
select tests.check((select count(*) from public.financial_categories) = 0, 'Famille & Amis : aucune catégorie financière visible');
select tests.check((select count(*) from public.financial_transactions) = 0, 'Famille & Amis : aucun mouvement financier visible');
rollback;

begin;
select tests.login('owner@test.fr');
set local role authenticated;
select tests.check((select count(*) from public.financial_categories) = 3, 'propriétaire : voit les catégories');
select tests.check(
  tests.denied($$ insert into public.financial_transactions (transaction_type, amount, transaction_date, category_id, description, source, recorded_by_member_id)
    values ('expense', 120, '2026-07-01', '30000000-0000-0000-0000-000000000003', 'Plombier', 'manual', '10000000-0000-0000-0000-0000000000b1') $$),
  'propriétaire non validateur : impossible de saisir un mouvement');
rollback;

begin;
select tests.login('validateur@test.fr');
set local role authenticated;
select tests.check(
  tests.affected($$ insert into public.financial_transactions (transaction_type, amount, transaction_date, category_id, description, source, recorded_by_member_id)
    values ('expense', 120, '2026-07-01', '30000000-0000-0000-0000-000000000003', 'Plombier', 'manual', '10000000-0000-0000-0000-0000000000e1') $$) = 1,
  'validateur : saisit une dépense');
select tests.check(
  tests.denied($$ insert into public.financial_transactions (transaction_type, amount, transaction_date, category_id, description, source, recorded_by_member_id)
    values ('expense', 120, '2026-07-01', '30000000-0000-0000-0000-000000000003', 'Plombier', 'manual', '10000000-0000-0000-0000-00000000000a') $$),
  'validateur : impossible d''enregistrer un mouvement au nom de quelqu''un d''autre');
select tests.check(
  tests.affected($$ update public.financial_categories set name = 'Revenus' where id = '30000000-0000-0000-0000-000000000001' $$) = 0,
  'validateur : la catégorie système « Locations » ne se renomme pas (FIN-01)');
select tests.check(
  tests.affected($$ delete from public.financial_categories where id = '30000000-0000-0000-0000-000000000002' $$) = 0,
  'validateur : une catégorie système ne se supprime pas (FIN-01)');
select tests.check(
  tests.affected($$ update public.financial_categories set name = 'Gros travaux' where id = '30000000-0000-0000-0000-000000000003' $$) = 1,
  'validateur : renomme une catégorie ordinaire');
rollback;

-- ------------------------------------------------------------
-- Fonctions sensibles (SEC-09, NOTIF-01)
-- ------------------------------------------------------------

begin;
select tests.logout();
set local role anon;
select tests.check(
  tests.denied($$ select public.restricted_rental_update_is_safe('20000000-0000-0000-0000-000000000001', now(), now(), 1, null, null, 0, 'pending', null, null, null, null, false) $$),
  'visiteur : garde des locations non exécutable (SEC-09)');
select tests.check(
  tests.denied($$ select public.claim_notification_outbox(10) $$),
  'visiteur : file des notifications inaccessible (NOTIF-01)');
select tests.check(
  tests.denied($$ select count(*) from public.notification_outbox $$),
  'visiteur : file des notifications illisible (NOTIF-01)');
rollback;
