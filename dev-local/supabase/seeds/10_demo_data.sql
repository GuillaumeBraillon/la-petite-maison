-- Données fictives du Supabase local (ROADMAP DB-02). Chargées après les migrations
-- (copie de supabase/migrations/ faite par scripts/local-supabase.sh).
--
-- Comptes (mot de passe pour tous : motdepasse) :
--   admin@local.test        Admin
--   validateur@local.test   Propriétaire validateur
--   proprio@local.test      Propriétaire
--   proprio2@local.test     Propriétaire
--   famille@local.test      Famille & Amis (rattaché à proprio)
--   attente@local.test      Demande d'accès en attente
-- Les dates des locations sont calculées à partir d'aujourd'hui.

-- ------------------------------------------------------------
-- Comptes de connexion (email + mot de passe)
-- ------------------------------------------------------------

with accounts (id, email, full_name) as (
  values
    ('00000000-0000-4000-8000-00000000000a'::uuid, 'admin@local.test', 'Alice Admin'),
    ('00000000-0000-4000-8000-0000000000e1'::uuid, 'validateur@local.test', 'Victor Valide'),
    ('00000000-0000-4000-8000-0000000000b1'::uuid, 'proprio@local.test', 'Olivier Proprio'),
    ('00000000-0000-4000-8000-0000000000b2'::uuid, 'proprio2@local.test', 'Odile Autre'),
    ('00000000-0000-4000-8000-0000000000c1'::uuid, 'famille@local.test', 'Sam Famille'),
    ('00000000-0000-4000-8000-0000000000d1'::uuid, 'attente@local.test', 'Paul Attente')
),
users as (
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  )
  select
    '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email,
    extensions.crypt('motdepasse', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('full_name', full_name), now(), now(),
    '', '', '', ''
  from accounts
  returning id, email
)
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), id, id::text, jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true), 'email', now(), now(), now()
from users;

-- ------------------------------------------------------------
-- Membres
-- ------------------------------------------------------------

insert into public.members (id, auth_user_id, email, first_name, last_name, label, role, is_editor, is_allowed, owner_id) values
  ('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a', 'admin@local.test', 'Alice', 'Admin', 'Admin', 'admin', false, true, null),
  ('10000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000e1', 'validateur@local.test', 'Victor', 'Valide', 'Validateur', 'owner', true, true, null),
  ('10000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000b1', 'proprio@local.test', 'Olivier', 'Proprio', 'Propriétaire', 'owner', false, true, null),
  ('10000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000b2', 'proprio2@local.test', 'Odile', 'Autre', 'Propriétaire', 'owner', false, true, null);

insert into public.members (id, auth_user_id, email, first_name, last_name, label, role, is_editor, is_allowed, owner_id) values
  ('10000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000c1', 'famille@local.test', 'Sam', 'Famille', 'Neveu', 'sub_member', false, true, '10000000-0000-4000-8000-0000000000b1'),
  ('10000000-0000-4000-8000-0000000000c2', null, null, 'Léa', 'Amie', 'Amie', 'sub_member', false, false, '10000000-0000-4000-8000-0000000000b2'),
  ('10000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d1', 'attente@local.test', 'Paul', 'Attente', 'Nouveau', 'sub_member', false, false, null);

-- ------------------------------------------------------------
-- Finances : catégories (créées par les migrations en production)
-- ------------------------------------------------------------

insert into public.financial_categories (transaction_type, name, is_system, code) values
  ('income', 'Locations', true, 'rentals'),
  ('income', 'Versements des propriétaires', true, 'owner_contributions'),
  ('income', 'Autres revenus', true, null),
  ('expense', 'Travaux', false, null),
  ('expense', 'Énergie', false, null),
  ('expense', 'Assurance', false, null);

-- ------------------------------------------------------------
-- Locations (du dimanche au dimanche, 10 h à Paris ; 5 € par nuit et par personne)
-- ------------------------------------------------------------

with sundays as (
  -- Dimanche de la semaine en cours, 10 h, heure de Paris
  select ((date_trunc('week', (now() at time zone 'Europe/Paris')::date + 1) - interval '1 day' + interval '10 hours') at time zone 'Europe/Paris') as this_sunday
)
insert into public.rentals (owner_id, sub_member_id, start_date, end_date, guest_count, price, status, notes)
select owner_id::uuid, sub_member_id::uuid, this_sunday + start_offset, this_sunday + end_offset, guests, price, status, notes
from sundays,
  (values
    -- Demande de Sam en attente, dans un mois
    ('10000000-0000-4000-8000-0000000000b1', '10000000-0000-4000-8000-0000000000c1', interval '28 days', interval '35 days', 3, 105, 'pending', 'Avec les enfants'),
    -- Séjour confirmé d'Olivier dans deux semaines
    ('10000000-0000-4000-8000-0000000000b1', null, interval '14 days', interval '21 days', 2, 70, 'confirmed', null),
    -- Séjour confirmé d'Odile pour Léa, qui chevauche la demande de Sam
    ('10000000-0000-4000-8000-0000000000b2', '10000000-0000-4000-8000-0000000000c2', interval '31 days', interval '38 days', 2, 70, 'confirmed', null),
    -- Demande refusée
    ('10000000-0000-4000-8000-0000000000b2', null, interval '42 days', interval '49 days', 4, 140, 'rejected', null)
  ) as data (owner_id, sub_member_id, start_offset, end_offset, guests, price, status, notes);

-- Séjours terminés : le premier reste à payer, le second est payé (revenu créé par le trigger)
with sundays as (
  select ((date_trunc('week', (now() at time zone 'Europe/Paris')::date + 1) - interval '1 day' + interval '10 hours') at time zone 'Europe/Paris') as this_sunday
)
insert into public.rentals (owner_id, start_date, end_date, actual_start_date, actual_end_date, guest_count, price, electricity_cost, total_price, status, is_paid)
select '10000000-0000-4000-8000-0000000000b1'::uuid, this_sunday - interval '21 days', this_sunday - interval '14 days', this_sunday - interval '21 days', this_sunday - interval '14 days', 2, 70, 18.4, 88.4, 'completed', false
from sundays
union all
select '10000000-0000-4000-8000-0000000000b2'::uuid, this_sunday - interval '56 days', this_sunday - interval '49 days', this_sunday - interval '56 days', this_sunday - interval '50 days', 2, 60, 12, 72, 'completed', true
from sundays;

-- Les événements créés par ces insertions ne concernent pas de vraies personnes.
delete from public.notification_outbox;
