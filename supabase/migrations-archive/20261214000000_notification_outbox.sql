-- ROADMAP NOTIF-01, étape 1 : file d'attente des notifications de location.
--
-- Chaque création, changement de statut, clôture, changement de paiement ou suppression d'une
-- location est enregistré dans `notification_outbox` par un trigger, quel que soit le poste qui
-- a fait l'action (et même si l'onglet se ferme juste après).
-- Étape 2 : l'Edge Function `process-notification-outbox` lit cette file en mode « à blanc »
-- (elle calcule et enregistre qui aurait été prévenu, sans rien envoyer). Les notifications
-- continuent de partir du navigateur comme avant.
--
-- Sécurité : RLS activée sans aucune policy, et aucun droit pour `anon` / `authenticated` :
-- seule la clé service-role (Edge Functions) lit la file, qui contient une copie de la location.
-- Le trigger ne bloque jamais l'écriture d'une location : en cas d'erreur, il émet un
-- avertissement et la location est enregistrée sans événement.

create table if not exists public.notification_outbox (
  id bigint generated always as identity primary key,
  event_type text not null,
  rental_id uuid not null,
  previous_status text,
  rental jsonb not null,
  actor_auth_user_id uuid,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  processed_at timestamptz,
  attempts integer not null default 0,
  last_error text,
  result jsonb,
  constraint notification_outbox_event_type_check check (
    event_type in ('rental_created', 'rental_status_changed', 'rental_completed', 'rental_payment_changed', 'rental_deleted')
  )
);

comment on table public.notification_outbox is
  'File des événements de location à notifier (ROADMAP NOTIF-01). Écrite par trg_rentals_enqueue_notification, lue par l''Edge Function process-notification-outbox.';

create index if not exists notification_outbox_pending_idx on public.notification_outbox (id) where processed_at is null;

alter table public.notification_outbox enable row level security;
revoke all on table public.notification_outbox from public, anon, authenticated;
grant all on table public.notification_outbox to service_role;

-- ------------------------------------------------------------
-- Trigger : un événement par action sur une location
-- ------------------------------------------------------------

create or replace function public.enqueue_rental_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := auth.uid();
begin
  begin
    if tg_op = 'INSERT' then
      insert into public.notification_outbox (event_type, rental_id, rental, actor_auth_user_id)
      values ('rental_created', new.id, to_jsonb(new), actor);

    elsif tg_op = 'UPDATE' then
      if new.status is distinct from old.status then
        insert into public.notification_outbox (event_type, rental_id, previous_status, rental, actor_auth_user_id)
        values (
          case when new.status = 'completed' then 'rental_completed' else 'rental_status_changed' end,
          new.id, old.status, to_jsonb(new), actor
        );
      elsif new.is_paid is distinct from old.is_paid then
        -- Paiement seul : un refus remet aussi la location « non payée » (trigger
        -- trg_void_rental_income_on_reject), mais l'application ne l'annonce pas comme un paiement.
        insert into public.notification_outbox (event_type, rental_id, rental, actor_auth_user_id)
        values ('rental_payment_changed', new.id, to_jsonb(new), actor);
      end if;

    elsif tg_op = 'DELETE' then
      insert into public.notification_outbox (event_type, rental_id, rental, actor_auth_user_id)
      values ('rental_deleted', old.id, to_jsonb(old), actor);
    end if;
  exception when others then
    raise warning 'enqueue_rental_notification (%): %', tg_op, sqlerrm;
  end;

  return null;
end;
$$;

revoke execute on function public.enqueue_rental_notification() from public, anon, authenticated;

drop trigger if exists trg_rentals_enqueue_notification on public.rentals;
create trigger trg_rentals_enqueue_notification
  after insert or update of status, is_paid or delete on public.rentals
  for each row execute function public.enqueue_rental_notification();

-- ------------------------------------------------------------
-- Réservation d'un lot d'événements (traitement concurrent sans doublon)
-- ------------------------------------------------------------

-- Un événement réservé depuis plus de 5 minutes sans être terminé est repris ;
-- après 5 tentatives, il est abandonné (visible avec `last_error`).
create or replace function public.claim_notification_outbox(batch_size integer default 20)
returns setof public.notification_outbox
language sql
security definer
set search_path = public
as $$
  update public.notification_outbox as outbox
  set claimed_at = now(), attempts = outbox.attempts + 1
  where outbox.id in (
    select pending.id
    from public.notification_outbox as pending
    where pending.processed_at is null
      and pending.attempts < 5
      and (pending.claimed_at is null or pending.claimed_at < now() - interval '5 minutes')
    order by pending.id
    limit greatest(1, least(batch_size, 100))
    for update skip locked
  )
  returning outbox.*;
$$;

revoke execute on function public.claim_notification_outbox(integer) from public, anon, authenticated;
grant execute on function public.claim_notification_outbox(integer) to service_role;
