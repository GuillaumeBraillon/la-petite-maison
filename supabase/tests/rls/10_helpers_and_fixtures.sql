-- Outils de test et jeu de données (chargés en `postgres`, après schema.sql).
--
-- Chaque fichier de test ouvre une transaction par scénario :
--   begin;
--   select tests.login('owner@test.fr');   -- session simulée de ce membre (claims JWT)
--   set local role authenticated;          -- puis les règles RLS s'appliquent
--   select tests.check(..., 'libellé');
--   rollback;                              -- les données de départ sont intactes pour la suite

create schema tests;
grant usage on schema tests to public;

-- Session simulée : `sub` = auth_user_id du membre, `email` = son email (comme un JWT Supabase).
create function tests.login(member_email text) returns void
language plpgsql
as $$
declare
  user_id uuid;
begin
  select id into user_id from auth.users where lower(email) = lower(member_email);
  if user_id is null then
    raise exception 'tests.login : compte inconnu %', member_email;
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', user_id, 'email', lower(member_email), 'role', 'authenticated')::text, true);
end;
$$;

-- Visiteur non connecté.
create function tests.logout() returns void
language sql
as $$ select set_config('request.jwt.claims', '{"role":"anon"}', true) $$;

create function tests.check(ok boolean, label text) returns void
language plpgsql
as $$
begin
  if ok is distinct from true then
    raise exception 'ÉCHEC : %', label;
  end if;
  raise notice 'ok - %', label;
end;
$$;

-- Nombre de lignes touchées par une écriture (sous RLS, un refus en lecture donne 0 sans erreur).
create function tests.affected(statement text) returns integer
language plpgsql
as $$
declare
  affected_rows integer;
begin
  execute statement;
  get diagnostics affected_rows = row_count;
  return affected_rows;
end;
$$;

-- Vrai si l'écriture est refusée par une erreur (policy WITH CHECK, garde, droits manquants).
create function tests.denied(statement text) returns boolean
language plpgsql
as $$
begin
  execute statement;
  return false;
exception
  when insufficient_privilege or check_violation or raise_exception then
    return true;
end;
$$;

grant execute on all functions in schema tests to public;

-- ------------------------------------------------------------
-- Comptes et membres
-- ------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test.fr'),
  ('00000000-0000-0000-0000-0000000000e1', 'validateur@test.fr'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner@test.fr'),
  ('00000000-0000-0000-0000-0000000000b2', 'owner2@test.fr'),
  ('00000000-0000-0000-0000-0000000000c1', 'famille@test.fr'),
  ('00000000-0000-0000-0000-0000000000c2', 'famille2@test.fr'),
  ('00000000-0000-0000-0000-0000000000d1', 'attente@test.fr'),
  ('00000000-0000-0000-0000-0000000000f1', 'inconnu@test.fr');

insert into public.members (id, auth_user_id, email, first_name, last_name, label, role, is_editor, is_allowed, owner_id) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'admin@test.fr', 'Alice', 'Admin', 'Admin', 'admin', false, true, null),
  ('10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'validateur@test.fr', 'Victor', 'Valide', 'Validateur', 'owner', true, true, null),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', 'owner@test.fr', 'Olivier', 'Proprio', 'Propriétaire', 'owner', false, true, null),
  ('10000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b2', 'owner2@test.fr', 'Odile', 'Autre', 'Propriétaire', 'owner', false, true, null);

insert into public.members (id, auth_user_id, email, first_name, last_name, label, role, is_editor, is_allowed, owner_id) values
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'famille@test.fr', 'Sam', 'Famille', 'Neveu', 'sub_member', false, true, '10000000-0000-0000-0000-0000000000b1'),
  ('10000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c2', 'famille2@test.fr', 'Sofia', 'Amie', 'Amie', 'sub_member', false, true, '10000000-0000-0000-0000-0000000000b2'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'attente@test.fr', 'Paul', 'Attente', 'Nouveau', 'sub_member', false, false, null);

-- ------------------------------------------------------------
-- Catégories financières système (créées par les migrations en production)
-- ------------------------------------------------------------

insert into public.financial_categories (id, transaction_type, name, is_system, code) values
  ('30000000-0000-0000-0000-000000000001', 'income', 'Locations', true, 'rentals'),
  ('30000000-0000-0000-0000-000000000002', 'income', 'Versements des propriétaires', true, 'owner_contributions'),
  ('30000000-0000-0000-0000-000000000003', 'expense', 'Travaux', false, null);

-- ------------------------------------------------------------
-- Locations (7 nuits × 2 personnes × 5 € = 70 €)
-- ------------------------------------------------------------

insert into public.rentals (id, owner_id, sub_member_id, start_date, end_date, guest_count, price, status, is_paid) values
  -- Demande en attente de Sam (membre d'Olivier)
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-0000000000c1',
   '2026-07-05 10:00+02', '2026-07-12 10:00+02', 2, 70, 'pending', false),
  -- Location confirmée d'Olivier
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-0000000000b1', null,
   '2026-08-02 10:00+02', '2026-08-09 10:00+02', 2, 70, 'confirmed', false),
  -- Location terminée d'Olivier, non payée
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-0000000000b1', null,
   '2026-06-07 10:00+02', '2026-06-14 10:00+02', 2, 70, 'completed', false),
  -- Location confirmée d'Odile
  ('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-0000000000b2', '10000000-0000-0000-0000-0000000000c2',
   '2026-09-06 10:00+02', '2026-09-13 10:00+02', 2, 70, 'confirmed', false);
