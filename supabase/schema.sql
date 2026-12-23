-- ============================================================
-- La Petite Maison : schéma de référence (instantané de PRODUCTION)
-- ============================================================
--
-- Généré le 2026-12-09 (mis à jour le 2026-12-23) depuis le projet Supabase "prod" (fhbnxlpsinlhtimmhvrh)
-- avec `supabase db dump --remote` (schéma uniquement, aucune donnée),
-- puis complété par la section Storage en fin de fichier.
-- Les schémas gérés par Supabase (auth, storage, realtime, extensions…) sont exclus.
--
-- Ce fichier décrit l'état RÉEL de la base de production. Il fait foi.
-- Il reflète la baseline (supabase/migrations/20261215000000_baseline.sql) et les migrations
-- suivantes ; les 22 migrations antérieures sont archivées dans supabase/migrations-archive/.
--
-- Lue par scripts/test-rls.sh, à mettre à jour à chaque régénération :
-- Dernière migration incluse : 20261223120000
--
-- Usage :
--   - Lecture / revue : c'est la référence pour connaître tables, fonctions,
--     triggers et policies RLS.
--   - Nouvelle base : ne pas l'exécuter, utiliser les migrations (baseline
--     20261215000000, ROADMAP DB-01). Exécuté sur Supabase, ce fichier donnerait
--     trop de droits (les droits par défaut de Supabase ne sont pas retirés).
--   - Base existante : NE PAS l'exécuter. Toute évolution passe par une nouvelle
--     migration dans supabase/migrations/, puis ce fichier est régénéré.
--
-- Régénérer après une migration :
--   supabase db dump --remote -f supabase/schema.sql   (nécessite Docker)
--   Sans Docker : `supabase db dump --remote --dry-run > /tmp/dump.sh`, puis
--   exécuter ce script avec un pg_dump >= 17 (ex. PATH=/opt/homebrew/opt/libpq/bin:$PATH),
--   et ré-ajouter l'en-tête et la section Storage ci-dessous.
--
-- Écarts connus avec l'ancien schema.sql (avant le 2026-12-09) :
--   - policy "owner_contribution_schedules_delete_unrecorded_editors" et garde de
--     réactivation des échéanciers : présentes ici (migrations du 2026-10-30) ;
--   - policies de feedback_messages / feedback_votes : présentes ici ;
--   - fonctions get_current_member_id/_role/_owner_id/_is_editor : héritage inutilisé,
--     supprimées par la migration 20261213000000 ;
--   - rls_auto_enable : fonction d'event trigger gérée par la plateforme Supabase.
-- ============================================================



SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE OR REPLACE FUNCTION "public"."auto_rental_price"("calc_start_date" timestamp with time zone, "calc_end_date" timestamp with time zone, "calc_guest_count" integer) RETURNS numeric
    LANGUAGE "sql" STABLE
    AS $$
  select greatest(
      1,
      (calc_end_date at time zone 'Europe/Paris')::date - (calc_start_date at time zone 'Europe/Paris')::date
    )::numeric
    * greatest(calc_guest_count, 1)::numeric
    * 5::numeric;
$$;


ALTER FUNCTION "public"."auto_rental_price"("calc_start_date" timestamp with time zone, "calc_end_date" timestamp with time zone, "calc_guest_count" integer) OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."notification_outbox" (
    "id" bigint NOT NULL,
    "event_type" "text" NOT NULL,
    "rental_id" "uuid" NOT NULL,
    "previous_status" "text",
    "rental" "jsonb" NOT NULL,
    "actor_auth_user_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "claimed_at" timestamp with time zone,
    "processed_at" timestamp with time zone,
    "attempts" integer DEFAULT 0 NOT NULL,
    "last_error" "text",
    "result" "jsonb",
    CONSTRAINT "notification_outbox_event_type_check" CHECK (("event_type" = ANY (ARRAY['rental_created'::"text", 'rental_status_changed'::"text", 'rental_completed'::"text", 'rental_payment_changed'::"text", 'rental_deleted'::"text"])))
);


ALTER TABLE "public"."notification_outbox" OWNER TO "postgres";


COMMENT ON TABLE "public"."notification_outbox" IS 'File des événements de location à notifier (ROADMAP NOTIF-01). Écrite par trg_rentals_enqueue_notification, lue par l''Edge Function process-notification-outbox.';



CREATE OR REPLACE FUNCTION "public"."claim_notification_outbox"("batch_size" integer DEFAULT 20) RETURNS SETOF "public"."notification_outbox"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."claim_notification_outbox"("batch_size" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."current_auth_email"() RETURNS "text"
    LANGUAGE "sql" STABLE
    AS $$
  select lower(nullif(auth.jwt()->>'email', ''));
$$;


ALTER FUNCTION "public"."current_auth_email"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."current_member_id"() RETURNS "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select m.id
  from public.members m
  where public.is_current_user_member_row(m.auth_user_id, m.email)
  order by case when m.auth_user_id = auth.uid() then 0 else 1 end
  limit 1;
$$;


ALTER FUNCTION "public"."current_member_id"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."current_member_is_admin"() RETURNS boolean
    LANGUAGE "sql" STABLE
    AS $$
  select public.current_member_is_allowed() and public.current_member_role() = 'admin';
$$;


ALTER FUNCTION "public"."current_member_is_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."current_member_is_allowed"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select coalesce(m.is_allowed, false)
  from public.members m
  where m.id = public.current_member_id()
  limit 1;
$$;


ALTER FUNCTION "public"."current_member_is_allowed"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."current_member_is_editor"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select coalesce(m.is_editor, false)
  from public.members m
  where m.id = public.current_member_id()
  limit 1;
$$;


ALTER FUNCTION "public"."current_member_is_editor"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."current_member_is_owner_editor"() RETURNS boolean
    LANGUAGE "sql" STABLE
    AS $$
  select public.current_member_is_allowed()
    and public.current_member_role() = 'owner'
    and public.current_member_is_editor();
$$;


ALTER FUNCTION "public"."current_member_is_owner_editor"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."current_member_owner_id"() RETURNS "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select m.owner_id
  from public.members m
  where m.id = public.current_member_id()
  limit 1;
$$;


ALTER FUNCTION "public"."current_member_owner_id"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."current_member_role"() RETURNS "text"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select m.role
  from public.members m
  where m.id = public.current_member_id()
  limit 1;
$$;


ALTER FUNCTION "public"."current_member_role"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."enqueue_rental_notification"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."enqueue_rental_notification"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."feedback_message_parent_is_top_level"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  if new.parent_id is not null then
    if exists (
      select 1 from public.feedback_messages p
      where p.id = new.parent_id
      and p.parent_id is not null
    ) then
      raise exception 'Une réponse ne peut pas avoir de parent qui est lui-même une réponse';
    end if;
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."feedback_message_parent_is_top_level"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."financial_payment_date_from_notes"("note_text" "text") RETURNS "date"
    LANGUAGE "plpgsql" IMMUTABLE
    SET "search_path" TO 'public'
    AS $$
declare
  match_parts text[];
  candidate_date date;
  payment_date date;
begin
  for match_parts in
    select regexp_matches(
      coalesce(note_text, ''),
      'Payé le ([0-9]{2}/[0-9]{2}/[0-9]{4})',
      'g'
    )
  loop
    begin
      candidate_date := to_date(match_parts[1], 'DD/MM/YYYY');
      if to_char(candidate_date, 'DD/MM/YYYY') = match_parts[1] then
        payment_date := candidate_date;
      end if;
    exception
      when datetime_field_overflow or invalid_datetime_format then
        null;
    end;
  end loop;

  return payment_date;
end;
$$;


ALTER FUNCTION "public"."financial_payment_date_from_notes"("note_text" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."guard_financial_category_identity"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  if new.id is distinct from old.id
    or new.transaction_type is distinct from old.transaction_type
    or new.is_system is distinct from old.is_system
    or new.code is distinct from old.code then
    raise exception 'L’identifiant, le type, le code et le statut système d’une catégorie ne peuvent pas être modifiés.';
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."guard_financial_category_identity"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."guard_owner_contribution_schedule_deactivation"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  if old.is_active = false and new.is_active = true then
    new.deactivated_at := null;
  elsif old.is_active = true and new.is_active = false then
    new.deactivated_at := (now() at time zone 'Europe/Paris')::date;
  elsif old.is_active = false and new.deactivated_at is distinct from old.deactivated_at then
    raise exception 'La date de désactivation d’une configuration historique ne peut pas être modifiée.';
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."guard_owner_contribution_schedule_deactivation"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."guard_owner_contribution_schedule_history"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  latest_received_due_date date;
begin
  select max(t.contribution_due_date)
    into latest_received_due_date
  from public.financial_transactions t
  where t.contribution_schedule_id = old.id
    and t.voided_at is null;

  if latest_received_due_date is null then
    return new;
  end if;

  if new.owner_id is distinct from old.owner_id
     or new.amount is distinct from old.amount
     or new.frequency is distinct from old.frequency
     or new.payment_day is distinct from old.payment_day
     or new.start_date is distinct from old.start_date then
    raise exception 'Des versements ont déjà été reçus pour cette configuration : seule la date de fin peut changer. Arrêtez-la et créez-en une nouvelle.';
  end if;

  if new.end_date < latest_received_due_date then
    raise exception 'La date de fin ne peut pas précéder le dernier versement reçu (%).', to_char(latest_received_due_date, 'DD/MM/YYYY');
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."guard_owner_contribution_schedule_history"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_current_user_member_row"("target_auth_user_id" "uuid", "target_email" "text") RETURNS boolean
    LANGUAGE "sql" STABLE
    AS $$
  select auth.uid() is not null
    and (
      target_auth_user_id = auth.uid()
      or (
        target_email is not null
        and public.current_auth_email() is not null
        and lower(target_email) = public.current_auth_email()
      )
    );
$$;


ALTER FUNCTION "public"."is_current_user_member_row"("target_auth_user_id" "uuid", "target_email" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."member_self_metadata_update_is_safe"("target_id" "uuid", "new_auth_user_id" "uuid", "new_email" "text", "new_is_allowed" boolean, "new_label" "text", "new_first_name" "text", "new_last_name" "text", "new_role" "text", "new_owner_id" "uuid", "new_is_editor" boolean, "new_address" "text") RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  current_row public.members;
begin
  select *
  into current_row
  from public.members
  where id = target_id
  limit 1;

  if current_row.id is null then
    return false;
  end if;

  if not public.is_current_user_member_row(current_row.auth_user_id, current_row.email) then
    return false;
  end if;

  if new_auth_user_id is distinct from auth.uid() then
    return false;
  end if;

  if public.current_auth_email() is not null and lower(coalesce(new_email, '')) <> public.current_auth_email() then
    return false;
  end if;

  return new_is_allowed is not distinct from current_row.is_allowed
    and new_label is not distinct from current_row.label
    and new_first_name is not distinct from current_row.first_name
    and new_last_name is not distinct from current_row.last_name
    and new_role is not distinct from current_row.role
    and new_owner_id is not distinct from current_row.owner_id
    and new_is_editor is not distinct from current_row.is_editor
    and new_address is not distinct from current_row.address;
end;
$$;


ALTER FUNCTION "public"."member_self_metadata_update_is_safe"("target_id" "uuid", "new_auth_user_id" "uuid", "new_email" "text", "new_is_allowed" boolean, "new_label" "text", "new_first_name" "text", "new_last_name" "text", "new_role" "text", "new_owner_id" "uuid", "new_is_editor" boolean, "new_address" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."owner_editor_member_update_is_safe"("target_id" "uuid", "new_role" "text", "new_is_allowed" boolean, "new_email" "text", "new_auth_user_id" "uuid", "new_is_editor" boolean) RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  current_row public.members;
begin
  -- Seul un validateur peut s'en servir (la policy l'exige déjà).
  if not coalesce(public.current_member_is_owner_editor(), false) then
    return false;
  end if;

  select *
  into current_row
  from public.members
  where id = target_id
  limit 1;

  if current_row.id is null then
    return false;
  end if;

  if current_row.role = 'admin' then
    return false;
  end if;

  -- Le compte de connexion lié n'est jamais modifiable par un validateur.
  if new_auth_user_id is distinct from current_row.auth_user_id then
    return false;
  end if;

  -- L'email d'un membre autorisé n'est modifiable que par un admin.
  if current_row.is_allowed
    and lower(new_email) is distinct from lower(current_row.email) then
    return false;
  end if;

  -- Décision D6 : rôle et statut « Validateur » réservés aux admins.
  return new_role is not distinct from current_row.role
    and new_is_editor is not distinct from current_row.is_editor
    and new_is_allowed is not distinct from current_row.is_allowed;
end;
$$;


ALTER FUNCTION "public"."owner_editor_member_update_is_safe"("target_id" "uuid", "new_role" "text", "new_is_allowed" boolean, "new_email" "text", "new_auth_user_id" "uuid", "new_is_editor" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."prevent_overlapping_owner_contribution_schedules"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  perform pg_advisory_xact_lock(hashtext(new.owner_id::text));

  if new.is_active and exists (
    select 1
    from public.owner_contribution_schedules existing
    where existing.owner_id = new.owner_id
      and existing.id <> new.id
      and daterange(
        existing.start_date,
        case when existing.is_active then existing.end_date else coalesce(existing.deactivated_at, existing.end_date) end,
        '[]'
      ) && daterange(new.start_date, new.end_date, '[]')
  ) then
    raise exception 'Ce propriétaire a déjà une configuration de versements active sur cette période.';
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."prevent_overlapping_owner_contribution_schedules"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."purge_push_subscriptions_of_revoked_member"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if old.auth_user_id is null then
    return null;
  end if;

  if tg_op = 'DELETE'
     or (old.is_allowed and not new.is_allowed)
     or new.auth_user_id is distinct from old.auth_user_id then
    delete from public.push_subscriptions where user_id = old.auth_user_id;
  end if;

  return null;
end;
$$;


ALTER FUNCTION "public"."purge_push_subscriptions_of_revoked_member"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."reset_total_on_restricted_stay_change"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
begin
  -- Un total envoyé explicitement n'est pas corrigé ici : la garde ci-dessus le refuse.
  if new.total_price is not distinct from old.total_price
    and (
      new.start_date is distinct from old.start_date
      or new.end_date is distinct from old.end_date
      or new.guest_count is distinct from old.guest_count
    )
    -- Sans session de membre (tâches serveur, éditeur SQL) : aucun effet.
    and public.current_member_role() in ('owner', 'sub_member')
    and not coalesce(public.current_member_is_owner_editor(), false) then
    new.total_price := null;
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."reset_total_on_restricted_stay_change"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."restricted_rental_insert_is_safe"("new_start_date" timestamp with time zone, "new_end_date" timestamp with time zone, "new_guest_count" integer, "new_price" numeric, "new_status" "text", "new_electricity_cost" numeric, "new_total_price" numeric, "new_actual_start_date" timestamp with time zone, "new_actual_end_date" timestamp with time zone, "new_is_paid" boolean) RETURNS boolean
    LANGUAGE "sql" STABLE
    AS $$
  select coalesce(new_status, '') = 'pending'
    and coalesce(new_is_paid, false) = false
    and new_price is not distinct from public.auto_rental_price(new_start_date, new_end_date, new_guest_count)
    and new_electricity_cost is null
    and new_total_price is null
    and (new_actual_start_date is null or new_actual_start_date = new_start_date)
    and (new_actual_end_date is null or new_actual_end_date = new_end_date);
$$;


ALTER FUNCTION "public"."restricted_rental_insert_is_safe"("new_start_date" timestamp with time zone, "new_end_date" timestamp with time zone, "new_guest_count" integer, "new_price" numeric, "new_status" "text", "new_electricity_cost" numeric, "new_total_price" numeric, "new_actual_start_date" timestamp with time zone, "new_actual_end_date" timestamp with time zone, "new_is_paid" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."restricted_rental_update_is_safe"("target_id" "uuid", "new_start_date" timestamp with time zone, "new_end_date" timestamp with time zone, "new_guest_count" integer, "new_owner_id" "uuid", "new_sub_member_id" "uuid", "new_price" numeric, "new_status" "text", "new_electricity_cost" numeric, "new_total_price" numeric, "new_actual_start_date" timestamp with time zone, "new_actual_end_date" timestamp with time zone, "new_is_paid" boolean) RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  current_row public.rentals;
  is_same_stay boolean;
begin
  -- Seul un membre autorisé peut s'en servir (les policies l'exigent déjà).
  if not coalesce(public.current_member_is_allowed(), false) then
    return false;
  end if;

  select *
  into current_row
  from public.rentals
  where id = target_id
  limit 1;

  if current_row.id is null then
    return false;
  end if;

  is_same_stay := new_start_date is not distinct from current_row.start_date
    and new_end_date is not distinct from current_row.end_date
    and new_guest_count is not distinct from current_row.guest_count;

  -- Décision D8 : location terminée ou payée, seules les notes (non contrôlées ici) changent.
  if (current_row.is_paid or current_row.status = 'completed')
    and not (is_same_stay and new_price is not distinct from current_row.price) then
    return false;
  end if;

  return (
      new_price is not distinct from public.auto_rental_price(new_start_date, new_end_date, new_guest_count)
      or (is_same_stay and new_price is not distinct from current_row.price)
    )
    -- Le total ne se saisit pas ; il est vidé quand le séjour change (trg_rentals_reset_total).
    and (
      case
        when is_same_stay then new_total_price is not distinct from current_row.total_price
        else new_total_price is null
      end
    )
    and new_owner_id is not distinct from current_row.owner_id
    and new_sub_member_id is not distinct from current_row.sub_member_id
    -- ROADMAP DATA-10 (décision D2) : déplacer les dates d'une location confirmée
    -- la repasse en attente de validation ; sinon le statut ne change pas.
    and (
      case
        when current_row.status = 'confirmed'
          and (new_start_date is distinct from current_row.start_date or new_end_date is distinct from current_row.end_date)
          then new_status = 'pending'
        else new_status is not distinct from current_row.status
      end
    )
    and new_electricity_cost is not distinct from current_row.electricity_cost
    and new_actual_start_date is not distinct from current_row.actual_start_date
    and new_actual_end_date is not distinct from current_row.actual_end_date
    and new_is_paid is not distinct from current_row.is_paid;
end;
$$;


ALTER FUNCTION "public"."restricted_rental_update_is_safe"("target_id" "uuid", "new_start_date" timestamp with time zone, "new_end_date" timestamp with time zone, "new_guest_count" integer, "new_owner_id" "uuid", "new_sub_member_id" "uuid", "new_price" numeric, "new_status" "text", "new_electricity_cost" numeric, "new_total_price" numeric, "new_actual_start_date" timestamp with time zone, "new_actual_end_date" timestamp with time zone, "new_is_paid" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rls_auto_enable"() RETURNS "event_trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog'
    AS $$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$$;


ALTER FUNCTION "public"."rls_auto_enable"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  new.updated_at = now();
  return new;
end;
$$;


ALTER FUNCTION "public"."set_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_rental_financial_transaction"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  location_category_id uuid;
  owner_label text;
  create_payment boolean;
  total_amount numeric(12, 2);
  electricity_amount numeric(12, 2);
  rental_amount numeric(12, 2);
  payment_date date;
begin
  -- ROADMAP FIN-01 : la catégorie est retrouvée par son code, plus par son nom.
  select id
  into location_category_id
  from public.financial_categories
  where code = 'rentals'
  limit 1;

  if location_category_id is null then
    raise exception 'La catégorie financière « Locations » est introuvable.';
  end if;

  select label
  into owner_label
  from public.members
  where id = new.owner_id;

  if tg_op = 'INSERT' then
    if not new.is_paid then
      return new;
    end if;
    create_payment := true;
  else
    if old.is_paid and not new.is_paid then
      update public.financial_transactions
      set voided_at = now()
      where rental_id = new.id
        and source = 'rental'
        and voided_at is null;
      return new;
    end if;

    if not new.is_paid then
      return new;
    end if;

    create_payment := not old.is_paid;
  end if;

  -- ROADMAP DATA-01 : total_price n'est pas toujours renseigné (création restreinte,
  -- passage à « Terminé » sans retoucher les montants). Sans total, on reprend le
  -- tarif + l'électricité au lieu de compter 0 €. Une location gratuite (tarif 0,
  -- sans électricité) reste bien à 0 €.
  total_amount := greatest(coalesce(new.total_price, new.price + coalesce(new.electricity_cost, 0), 0), 0);
  electricity_amount := least(total_amount, greatest(round(coalesce(new.electricity_cost, 0), 2), 0));
  rental_amount := total_amount - electricity_amount;

  if create_payment then
    payment_date := (now() at time zone 'Europe/Paris')::date;
  else
    select transaction_date
    into payment_date
    from public.financial_transactions
    where rental_id = new.id
      and source = 'rental'
      and rental_component = 'rent'
      and voided_at is null
    limit 1;

    payment_date := coalesce(payment_date, (now() at time zone 'Europe/Paris')::date);
  end if;

  insert into public.financial_transactions (
    transaction_type,
    amount,
    transaction_date,
    category_id,
    description,
    source,
    rental_id,
    rental_component,
    recorded_by_member_id
  )
  values (
    'income',
    rental_amount,
    payment_date,
    location_category_id,
    concat('Paiement de location — ', coalesce(owner_label, 'Propriétaire'), ' — ', to_char(new.start_date at time zone 'Europe/Paris', 'DD/MM/YYYY')),
    'rental',
    new.id,
    'rent',
    public.current_member_id()
  )
  on conflict (rental_id, rental_component)
    where source = 'rental' and rental_id is not null and rental_component is not null and voided_at is null
  do update set
    amount = excluded.amount,
    description = excluded.description,
    voided_at = null;

  if electricity_amount > 0 then
    insert into public.financial_transactions (
      transaction_type,
      amount,
      transaction_date,
      category_id,
      description,
      source,
      rental_id,
      rental_component,
      recorded_by_member_id
    )
    values (
      'income',
      electricity_amount,
      payment_date,
      location_category_id,
      concat('Électricité de location — ', coalesce(owner_label, 'Propriétaire'), ' — ', to_char(new.start_date at time zone 'Europe/Paris', 'DD/MM/YYYY')),
      'rental',
      new.id,
      'electricity',
      public.current_member_id()
    )
    on conflict (rental_id, rental_component)
      where source = 'rental' and rental_id is not null and rental_component is not null and voided_at is null
    do update set
      amount = excluded.amount,
      description = excluded.description,
      voided_at = null;
  else
    update public.financial_transactions
    set voided_at = now()
    where rental_id = new.id
      and source = 'rental'
      and rental_component = 'electricity'
      and voided_at is null;
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."sync_rental_financial_transaction"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."validate_financial_transaction_category"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
begin
  if new.category_id is distinct from old.category_id and not exists (
    select 1
    from public.financial_categories category
    where category.id = new.category_id
      and category.is_active = true
  ) then
    raise exception 'La catégorie sélectionnée est désactivée.';
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."validate_financial_transaction_category"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."validate_financial_transaction_owner"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
declare
  linked_owner_id uuid;
  owner_changed boolean := true;
begin
  if tg_op = 'UPDATE' then
    owner_changed := new.owner_id is distinct from old.owner_id;
  end if;

  if new.rental_id is not null then
    select owner_id
    into linked_owner_id
    from public.rentals
    where id = new.rental_id;

    if linked_owner_id is not null then
      new.owner_id := linked_owner_id;
    end if;
  elsif new.contribution_schedule_id is not null then
    select owner_id
    into linked_owner_id
    from public.owner_contribution_schedules
    where id = new.contribution_schedule_id;

    if linked_owner_id is null then
      raise exception 'La configuration de versements est introuvable.';
    end if;

    if new.owner_id is not null and new.owner_id <> linked_owner_id then
      raise exception 'Le propriétaire ne correspond pas à la configuration de versements.';
    end if;

    new.owner_id := linked_owner_id;
  -- Supprimer une location détache ses paiements (rental_id vidé) sans changer le propriétaire.
  elsif new.owner_id is not null and owner_changed and not exists (
    select 1
    from public.members eligible_owner
    where eligible_owner.id = new.owner_id
      and eligible_owner.role = 'owner'
      and eligible_owner.is_allowed = true
  ) then
    raise exception 'Le propriétaire sélectionné n’est pas autorisé.';
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."validate_financial_transaction_owner"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."void_rental_income_on_removal"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if tg_op = 'DELETE' then
    update public.financial_transactions
    set voided_at = now()
    where rental_id = old.id
      and source = 'rental'
      and voided_at is null;
    return old;
  end if;

  -- UPDATE : passage au statut « refusée »
  if new.status = 'rejected' and old.status is distinct from 'rejected' then
    new.is_paid := false;
    update public.financial_transactions
    set voided_at = now()
    where rental_id = new.id
      and source = 'rental'
      and voided_at is null;
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."void_rental_income_on_removal"() OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."feedback_messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "author_id" "uuid",
    "category" "text" NOT NULL,
    "body" "text" NOT NULL,
    "parent_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "feedback_messages_body_check" CHECK (("length"(TRIM(BOTH FROM "body")) > 0)),
    CONSTRAINT "feedback_messages_category_check" CHECK (("category" = ANY (ARRAY['equipment'::"text", 'rentals'::"text", 'local'::"text", 'rules'::"text", 'other'::"text"])))
);


ALTER TABLE "public"."feedback_messages" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."feedback_votes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "message_id" "uuid" NOT NULL,
    "member_id" "uuid" NOT NULL,
    "value" smallint NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "feedback_votes_value_check" CHECK (("value" = ANY (ARRAY['-1'::integer, 1])))
);


ALTER TABLE "public"."feedback_votes" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."financial_categories" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "transaction_type" "text" NOT NULL,
    "name" "text" NOT NULL,
    "is_system" boolean DEFAULT false NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_by_member_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "code" "text",
    CONSTRAINT "financial_categories_code_check" CHECK ((("code" IS NULL) OR (("transaction_type" = 'income'::"text") AND ("code" = ANY (ARRAY['rentals'::"text", 'owner_contributions'::"text"]))))),
    CONSTRAINT "financial_categories_name_check" CHECK (("length"(TRIM(BOTH FROM "name")) > 0)),
    CONSTRAINT "financial_categories_transaction_type_check" CHECK (("transaction_type" = ANY (ARRAY['income'::"text", 'expense'::"text"])))
);


ALTER TABLE "public"."financial_categories" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."financial_transactions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "transaction_type" "text" NOT NULL,
    "amount" numeric(12,2) NOT NULL,
    "transaction_date" "date",
    "category_id" "uuid" NOT NULL,
    "description" "text" DEFAULT ''::"text" NOT NULL,
    "source" "text" DEFAULT 'manual'::"text" NOT NULL,
    "rental_id" "uuid",
    "contribution_schedule_id" "uuid",
    "contribution_due_date" "date",
    "recorded_by_member_id" "uuid",
    "voided_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "rental_component" "text",
    "owner_id" "uuid",
    CONSTRAINT "financial_transactions_amount_chk" CHECK ((("amount" >= (0)::numeric) AND (("amount" > (0)::numeric) OR ("source" = 'rental'::"text")))),
    CONSTRAINT "financial_transactions_date_chk" CHECK ((("source" = 'rental'::"text") OR ("transaction_date" IS NOT NULL))),
    CONSTRAINT "financial_transactions_source_check" CHECK (("source" = ANY (ARRAY['manual'::"text", 'rental'::"text"]))),
    CONSTRAINT "financial_transactions_source_link_chk" CHECK (((("source" = 'rental'::"text") AND ("transaction_type" = 'income'::"text") AND ("rental_component" IS NOT NULL) AND ("rental_component" = ANY (ARRAY['rent'::"text", 'electricity'::"text"])) AND ("contribution_schedule_id" IS NULL) AND ("contribution_due_date" IS NULL)) OR (("source" = 'manual'::"text") AND ("rental_id" IS NULL) AND ("rental_component" IS NULL) AND (("contribution_schedule_id" IS NULL) = ("contribution_due_date" IS NULL)) AND (("contribution_schedule_id" IS NULL) OR ("transaction_type" = 'income'::"text"))))),
    CONSTRAINT "financial_transactions_transaction_type_check" CHECK (("transaction_type" = ANY (ARRAY['income'::"text", 'expense'::"text"])))
);


ALTER TABLE "public"."financial_transactions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."members" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "is_allowed" boolean DEFAULT false NOT NULL,
    "label" "text" DEFAULT ''::"text" NOT NULL,
    "first_name" "text" DEFAULT ''::"text" NOT NULL,
    "last_name" "text" DEFAULT ''::"text" NOT NULL,
    "role" "text" DEFAULT 'sub_member'::"text" NOT NULL,
    "email" "text",
    "address" "text",
    "owner_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "avatar_url" "text",
    "is_editor" boolean DEFAULT false NOT NULL,
    "last_login" timestamp with time zone,
    "auth_user_id" "uuid",
    "auth_provider" "text",
    "email_notifications_enabled" boolean DEFAULT true NOT NULL,
    "last_inactive_reminder_at" timestamp with time zone,
    CONSTRAINT "members_allow_requires_profile_chk" CHECK ((("is_allowed" = false) OR (("length"(TRIM(BOTH FROM "label")) > 0) AND ("length"(TRIM(BOTH FROM "first_name")) > 0) AND ("length"(TRIM(BOTH FROM "last_name")) > 0)))),
    CONSTRAINT "members_role_check" CHECK (("role" = ANY (ARRAY['admin'::"text", 'owner'::"text", 'sub_member'::"text"])))
);


ALTER TABLE "public"."members" OWNER TO "postgres";


COMMENT ON COLUMN "public"."members"."is_editor" IS 'For role=owner: true = can edit locations & members, false = read-only access';



COMMENT ON COLUMN "public"."members"."email_notifications_enabled" IS 'Préférence utilisateur : true = recevoir les notifications par email (Brevo). Activé par défaut (opt-out).';



ALTER TABLE "public"."notification_outbox" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."notification_outbox_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."owner_contribution_schedules" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_id" "uuid" NOT NULL,
    "amount" numeric(12,2) NOT NULL,
    "frequency" "text" NOT NULL,
    "start_date" "date" NOT NULL,
    "end_date" "date" NOT NULL,
    "payment_day" smallint DEFAULT 1 NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "deactivated_at" "date",
    "created_by_member_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "owner_contribution_schedules_amount_check" CHECK (("amount" > (0)::numeric)),
    CONSTRAINT "owner_contribution_schedules_date_order_chk" CHECK (("end_date" >= "start_date")),
    CONSTRAINT "owner_contribution_schedules_frequency_check" CHECK (("frequency" = ANY (ARRAY['monthly'::"text", 'quarterly'::"text", 'annual'::"text"]))),
    CONSTRAINT "owner_contribution_schedules_payment_day_check" CHECK ((("payment_day" >= 1) AND ("payment_day" <= 31)))
);


ALTER TABLE "public"."owner_contribution_schedules" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."public_page" (
    "id" integer DEFAULT 1 NOT NULL,
    "title" "text" DEFAULT 'La Petite Maison'::"text" NOT NULL,
    "subtitle" "text",
    "description" "text",
    "practical_info" "text",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "public_page_id_check" CHECK (("id" = 1))
);


ALTER TABLE "public"."public_page" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."public_page_images" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "storage_path" "text" NOT NULL,
    "caption" "text",
    "position" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."public_page_images" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."push_subscriptions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "endpoint" "text" NOT NULL,
    "p256dh" "text" NOT NULL,
    "auth" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."push_subscriptions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."rentals" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "start_date" timestamp with time zone NOT NULL,
    "end_date" timestamp with time zone NOT NULL,
    "owner_id" "uuid" NOT NULL,
    "sub_member_id" "uuid",
    "guest_count" integer DEFAULT 1 NOT NULL,
    "price" numeric(10,2) DEFAULT 0 NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "electricity_cost" numeric,
    "actual_start_date" timestamp with time zone,
    "actual_end_date" timestamp with time zone,
    "total_price" numeric(10,2),
    "is_paid" boolean DEFAULT false NOT NULL,
    CONSTRAINT "rentals_date_order_chk" CHECK (("end_date" > "start_date")),
    CONSTRAINT "rentals_electricity_cost_check" CHECK ((("electricity_cost" IS NULL) OR (("electricity_cost" >= (0)::numeric) AND ("electricity_cost" = "round"("electricity_cost", 2))))),
    CONSTRAINT "rentals_guest_count_check" CHECK (("guest_count" >= 1)),
    CONSTRAINT "rentals_price_check" CHECK (("price" >= (0)::numeric)),
    CONSTRAINT "rentals_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'confirmed'::"text", 'rejected'::"text", 'completed'::"text"])))
);


ALTER TABLE "public"."rentals" OWNER TO "postgres";


COMMENT ON COLUMN "public"."rentals"."actual_start_date" IS 'Date de début réelle du séjour — renseignée lors de la clôture si différente de start_date';



COMMENT ON COLUMN "public"."rentals"."actual_end_date" IS 'Date de fin réelle du séjour — renseignée lors de la clôture si différente de end_date';



COMMENT ON COLUMN "public"."rentals"."total_price" IS 'Total final de la location (tarif + coût électrique) — renseigné et modifiable lors de la clôture';



CREATE TABLE IF NOT EXISTS "public"."user_notifications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "type" "text" NOT NULL,
    "title" "text" NOT NULL,
    "body" "text" NOT NULL,
    "url" "text",
    "is_read" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "user_notifications_type_check" CHECK (("type" = ANY (ARRAY['rental_created'::"text", 'rental_confirmed'::"text", 'rental_rejected'::"text", 'rental_reminder'::"text", 'rental_completed'::"text", 'rental_deleted'::"text", 'rental_paid'::"text", 'request_pending'::"text", 'app_updated'::"text", 'suggestion_posted'::"text"])))
);


ALTER TABLE "public"."user_notifications" OWNER TO "postgres";


ALTER TABLE ONLY "public"."feedback_messages"
    ADD CONSTRAINT "feedback_messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."feedback_votes"
    ADD CONSTRAINT "feedback_votes_message_id_member_id_key" UNIQUE ("message_id", "member_id");



ALTER TABLE ONLY "public"."feedback_votes"
    ADD CONSTRAINT "feedback_votes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."financial_categories"
    ADD CONSTRAINT "financial_categories_id_transaction_type_key" UNIQUE ("id", "transaction_type");



ALTER TABLE ONLY "public"."financial_categories"
    ADD CONSTRAINT "financial_categories_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."financial_transactions"
    ADD CONSTRAINT "financial_transactions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."members"
    ADD CONSTRAINT "members_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."notification_outbox"
    ADD CONSTRAINT "notification_outbox_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."owner_contribution_schedules"
    ADD CONSTRAINT "owner_contribution_schedules_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."public_page_images"
    ADD CONSTRAINT "public_page_images_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."public_page_images"
    ADD CONSTRAINT "public_page_images_storage_path_key" UNIQUE ("storage_path");



ALTER TABLE ONLY "public"."public_page"
    ADD CONSTRAINT "public_page_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."push_subscriptions"
    ADD CONSTRAINT "push_subscriptions_endpoint_key" UNIQUE ("endpoint");



ALTER TABLE ONLY "public"."push_subscriptions"
    ADD CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."rentals"
    ADD CONSTRAINT "rentals_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_notifications"
    ADD CONSTRAINT "user_notifications_pkey" PRIMARY KEY ("id");



CREATE INDEX "feedback_messages_author_id_idx" ON "public"."feedback_messages" USING "btree" ("author_id");



CREATE INDEX "feedback_messages_category_idx" ON "public"."feedback_messages" USING "btree" ("category");



CREATE INDEX "feedback_messages_created_at_idx" ON "public"."feedback_messages" USING "btree" ("created_at");



CREATE INDEX "feedback_messages_parent_id_idx" ON "public"."feedback_messages" USING "btree" ("parent_id");



CREATE INDEX "feedback_votes_member_id_idx" ON "public"."feedback_votes" USING "btree" ("member_id");



CREATE INDEX "feedback_votes_message_id_idx" ON "public"."feedback_votes" USING "btree" ("message_id");



CREATE UNIQUE INDEX "financial_categories_code_unique_idx" ON "public"."financial_categories" USING "btree" ("code") WHERE ("code" IS NOT NULL);



CREATE UNIQUE INDEX "financial_categories_name_unique_idx" ON "public"."financial_categories" USING "btree" ("transaction_type", "lower"("name"));



CREATE UNIQUE INDEX "financial_transactions_active_contribution_unique_idx" ON "public"."financial_transactions" USING "btree" ("contribution_schedule_id", "contribution_due_date") WHERE (("source" = 'manual'::"text") AND ("contribution_schedule_id" IS NOT NULL) AND ("voided_at" IS NULL));



CREATE UNIQUE INDEX "financial_transactions_active_rental_component_unique_idx" ON "public"."financial_transactions" USING "btree" ("rental_id", "rental_component") WHERE (("source" = 'rental'::"text") AND ("rental_id" IS NOT NULL) AND ("rental_component" IS NOT NULL) AND ("voided_at" IS NULL));



CREATE INDEX "financial_transactions_category_idx" ON "public"."financial_transactions" USING "btree" ("category_id");



CREATE INDEX "financial_transactions_date_idx" ON "public"."financial_transactions" USING "btree" ("transaction_date") WHERE ("voided_at" IS NULL);



CREATE INDEX "financial_transactions_rental_idx" ON "public"."financial_transactions" USING "btree" ("rental_id") WHERE ("rental_id" IS NOT NULL);



CREATE UNIQUE INDEX "members_auth_user_id_unique_idx" ON "public"."members" USING "btree" ("auth_user_id") WHERE ("auth_user_id" IS NOT NULL);



CREATE UNIQUE INDEX "members_email_unique_idx" ON "public"."members" USING "btree" ("lower"("email"));



CREATE INDEX "members_is_allowed_idx" ON "public"."members" USING "btree" ("is_allowed");



CREATE INDEX "members_last_inactive_reminder_at_idx" ON "public"."members" USING "btree" ("last_inactive_reminder_at");



CREATE INDEX "members_last_name_idx" ON "public"."members" USING "btree" ("last_name");



CREATE INDEX "members_owner_id_idx" ON "public"."members" USING "btree" ("owner_id");



CREATE INDEX "members_role_idx" ON "public"."members" USING "btree" ("role");



CREATE INDEX "notification_outbox_pending_idx" ON "public"."notification_outbox" USING "btree" ("id") WHERE ("processed_at" IS NULL);



CREATE INDEX "owner_contribution_schedules_owner_idx" ON "public"."owner_contribution_schedules" USING "btree" ("owner_id", "start_date", "end_date");



CREATE INDEX "public_page_images_position_idx" ON "public"."public_page_images" USING "btree" ("position");



CREATE INDEX "push_subscriptions_user_id_idx" ON "public"."push_subscriptions" USING "btree" ("user_id");



CREATE INDEX "rentals_end_date_idx" ON "public"."rentals" USING "btree" ("end_date");



CREATE INDEX "rentals_is_paid_idx" ON "public"."rentals" USING "btree" ("is_paid");



CREATE INDEX "rentals_owner_id_idx" ON "public"."rentals" USING "btree" ("owner_id");



CREATE INDEX "rentals_start_date_idx" ON "public"."rentals" USING "btree" ("start_date");



CREATE INDEX "rentals_status_idx" ON "public"."rentals" USING "btree" ("status");



CREATE INDEX "rentals_sub_member_id_idx" ON "public"."rentals" USING "btree" ("sub_member_id");



CREATE INDEX "user_notifications_user_id_created_at_idx" ON "public"."user_notifications" USING "btree" ("user_id", "created_at" DESC);



CREATE INDEX "user_notifications_user_id_idx" ON "public"."user_notifications" USING "btree" ("user_id");



CREATE INDEX "user_notifications_user_id_is_read_idx" ON "public"."user_notifications" USING "btree" ("user_id", "is_read");



CREATE OR REPLACE TRIGGER "trg_feedback_messages_parent_top_level" BEFORE INSERT OR UPDATE ON "public"."feedback_messages" FOR EACH ROW EXECUTE FUNCTION "public"."feedback_message_parent_is_top_level"();



CREATE OR REPLACE TRIGGER "trg_feedback_messages_set_updated_at" BEFORE UPDATE ON "public"."feedback_messages" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_financial_categories_guard_identity" BEFORE UPDATE OF "id", "transaction_type", "is_system", "code" ON "public"."financial_categories" FOR EACH ROW EXECUTE FUNCTION "public"."guard_financial_category_identity"();



CREATE OR REPLACE TRIGGER "trg_financial_categories_set_updated_at" BEFORE UPDATE ON "public"."financial_categories" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_financial_transactions_set_updated_at" BEFORE UPDATE ON "public"."financial_transactions" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_financial_transactions_validate_category" BEFORE UPDATE OF "category_id" ON "public"."financial_transactions" FOR EACH ROW EXECUTE FUNCTION "public"."validate_financial_transaction_category"();



CREATE OR REPLACE TRIGGER "trg_financial_transactions_validate_owner" BEFORE INSERT OR UPDATE OF "owner_id", "rental_id", "contribution_schedule_id" ON "public"."financial_transactions" FOR EACH ROW EXECUTE FUNCTION "public"."validate_financial_transaction_owner"();



CREATE OR REPLACE TRIGGER "trg_members_purge_push_subscriptions" AFTER DELETE OR UPDATE OF "is_allowed", "auth_user_id" ON "public"."members" FOR EACH ROW EXECUTE FUNCTION "public"."purge_push_subscriptions_of_revoked_member"();



CREATE OR REPLACE TRIGGER "trg_members_set_updated_at" BEFORE UPDATE ON "public"."members" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_owner_contribution_schedules_guard_deactivation" BEFORE UPDATE ON "public"."owner_contribution_schedules" FOR EACH ROW EXECUTE FUNCTION "public"."guard_owner_contribution_schedule_deactivation"();



CREATE OR REPLACE TRIGGER "trg_owner_contribution_schedules_guard_history" BEFORE UPDATE ON "public"."owner_contribution_schedules" FOR EACH ROW EXECUTE FUNCTION "public"."guard_owner_contribution_schedule_history"();



CREATE OR REPLACE TRIGGER "trg_owner_contribution_schedules_prevent_overlap" BEFORE INSERT OR UPDATE ON "public"."owner_contribution_schedules" FOR EACH ROW EXECUTE FUNCTION "public"."prevent_overlapping_owner_contribution_schedules"();



CREATE OR REPLACE TRIGGER "trg_owner_contribution_schedules_set_updated_at" BEFORE UPDATE ON "public"."owner_contribution_schedules" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_public_page_set_updated_at" BEFORE UPDATE ON "public"."public_page" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_rentals_enqueue_notification" AFTER INSERT OR DELETE OR UPDATE OF "status", "is_paid" ON "public"."rentals" FOR EACH ROW EXECUTE FUNCTION "public"."enqueue_rental_notification"();



CREATE OR REPLACE TRIGGER "trg_rentals_reset_total" BEFORE UPDATE OF "start_date", "end_date", "guest_count" ON "public"."rentals" FOR EACH ROW EXECUTE FUNCTION "public"."reset_total_on_restricted_stay_change"();



CREATE OR REPLACE TRIGGER "trg_rentals_set_updated_at" BEFORE UPDATE ON "public"."rentals" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_sync_rental_financial_transaction" AFTER INSERT OR UPDATE OF "is_paid", "price", "electricity_cost", "total_price" ON "public"."rentals" FOR EACH ROW EXECUTE FUNCTION "public"."sync_rental_financial_transaction"();



CREATE OR REPLACE TRIGGER "trg_void_rental_income_on_delete" BEFORE DELETE ON "public"."rentals" FOR EACH ROW EXECUTE FUNCTION "public"."void_rental_income_on_removal"();



CREATE OR REPLACE TRIGGER "trg_void_rental_income_on_reject" BEFORE UPDATE OF "status" ON "public"."rentals" FOR EACH ROW EXECUTE FUNCTION "public"."void_rental_income_on_removal"();



ALTER TABLE ONLY "public"."feedback_messages"
    ADD CONSTRAINT "feedback_messages_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "public"."members"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."feedback_messages"
    ADD CONSTRAINT "feedback_messages_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "public"."feedback_messages"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."feedback_votes"
    ADD CONSTRAINT "feedback_votes_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."feedback_votes"
    ADD CONSTRAINT "feedback_votes_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "public"."feedback_messages"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."financial_categories"
    ADD CONSTRAINT "financial_categories_created_by_member_id_fkey" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."members"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."financial_transactions"
    ADD CONSTRAINT "financial_transactions_category_type_fk" FOREIGN KEY ("category_id", "transaction_type") REFERENCES "public"."financial_categories"("id", "transaction_type") ON UPDATE RESTRICT ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."financial_transactions"
    ADD CONSTRAINT "financial_transactions_contribution_schedule_id_fkey" FOREIGN KEY ("contribution_schedule_id") REFERENCES "public"."owner_contribution_schedules"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."financial_transactions"
    ADD CONSTRAINT "financial_transactions_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "public"."members"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."financial_transactions"
    ADD CONSTRAINT "financial_transactions_recorded_by_member_id_fkey" FOREIGN KEY ("recorded_by_member_id") REFERENCES "public"."members"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."financial_transactions"
    ADD CONSTRAINT "financial_transactions_rental_id_fkey" FOREIGN KEY ("rental_id") REFERENCES "public"."rentals"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."members"
    ADD CONSTRAINT "members_auth_user_id_fkey" FOREIGN KEY ("auth_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."members"
    ADD CONSTRAINT "members_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "public"."members"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."owner_contribution_schedules"
    ADD CONSTRAINT "owner_contribution_schedules_created_by_member_id_fkey" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."members"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."owner_contribution_schedules"
    ADD CONSTRAINT "owner_contribution_schedules_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "public"."members"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."push_subscriptions"
    ADD CONSTRAINT "push_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."rentals"
    ADD CONSTRAINT "rentals_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "public"."members"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."rentals"
    ADD CONSTRAINT "rentals_sub_member_id_fkey" FOREIGN KEY ("sub_member_id") REFERENCES "public"."members"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."user_notifications"
    ADD CONSTRAINT "user_notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



CREATE POLICY "Users delete own allowed notifications" ON "public"."user_notifications" FOR DELETE USING ((("auth"."uid"() = "user_id") AND "public"."current_member_is_allowed"()));



CREATE POLICY "Users manage own allowed subscriptions" ON "public"."push_subscriptions" USING ((("auth"."uid"() = "user_id") AND "public"."current_member_is_allowed"())) WITH CHECK ((("auth"."uid"() = "user_id") AND "public"."current_member_is_allowed"()));



CREATE POLICY "Users read own allowed notifications" ON "public"."user_notifications" FOR SELECT USING ((("auth"."uid"() = "user_id") AND "public"."current_member_is_allowed"()));



CREATE POLICY "Users update own allowed notifications" ON "public"."user_notifications" FOR UPDATE USING ((("auth"."uid"() = "user_id") AND "public"."current_member_is_allowed"())) WITH CHECK ((("auth"."uid"() = "user_id") AND "public"."current_member_is_allowed"()));



ALTER TABLE "public"."feedback_messages" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "feedback_messages_delete_author_or_admin" ON "public"."feedback_messages" FOR DELETE USING (("public"."current_member_is_allowed"() AND (("author_id" = "public"."current_member_id"()) OR "public"."current_member_is_admin"())));



CREATE POLICY "feedback_messages_insert_admin_owner" ON "public"."feedback_messages" FOR INSERT WITH CHECK (("public"."current_member_is_allowed"() AND ("public"."current_member_role"() = ANY (ARRAY['admin'::"text", 'owner'::"text"])) AND ("author_id" = "public"."current_member_id"())));



CREATE POLICY "feedback_messages_select_allowed" ON "public"."feedback_messages" FOR SELECT USING ("public"."current_member_is_allowed"());



CREATE POLICY "feedback_messages_update_author_or_admin" ON "public"."feedback_messages" FOR UPDATE USING (("public"."current_member_is_allowed"() AND (("author_id" = "public"."current_member_id"()) OR "public"."current_member_is_admin"()))) WITH CHECK (("public"."current_member_is_allowed"() AND (("author_id" = "public"."current_member_id"()) OR "public"."current_member_is_admin"())));



ALTER TABLE "public"."feedback_votes" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "feedback_votes_delete_own" ON "public"."feedback_votes" FOR DELETE USING (("public"."current_member_is_allowed"() AND ("member_id" = "public"."current_member_id"())));



CREATE POLICY "feedback_votes_insert_own" ON "public"."feedback_votes" FOR INSERT WITH CHECK (("public"."current_member_is_allowed"() AND ("member_id" = "public"."current_member_id"())));



CREATE POLICY "feedback_votes_select_allowed" ON "public"."feedback_votes" FOR SELECT USING ("public"."current_member_is_allowed"());



CREATE POLICY "feedback_votes_update_own" ON "public"."feedback_votes" FOR UPDATE USING (("public"."current_member_is_allowed"() AND ("member_id" = "public"."current_member_id"()))) WITH CHECK (("public"."current_member_is_allowed"() AND ("member_id" = "public"."current_member_id"())));



ALTER TABLE "public"."financial_categories" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "financial_categories_delete_editors" ON "public"."financial_categories" FOR DELETE USING ((("public"."current_member_is_admin"() OR "public"."current_member_is_owner_editor"()) AND ("is_system" = false)));



CREATE POLICY "financial_categories_insert_editors" ON "public"."financial_categories" FOR INSERT WITH CHECK ((("public"."current_member_is_admin"() OR "public"."current_member_is_owner_editor"()) AND ("is_system" = false) AND ("code" IS NULL) AND ("created_by_member_id" = "public"."current_member_id"())));



CREATE POLICY "financial_categories_select_owners_admins" ON "public"."financial_categories" FOR SELECT USING (("public"."current_member_is_allowed"() AND ("public"."current_member_role"() = ANY (ARRAY['admin'::"text", 'owner'::"text"]))));



CREATE POLICY "financial_categories_update_editors" ON "public"."financial_categories" FOR UPDATE USING ((("public"."current_member_is_admin"() OR "public"."current_member_is_owner_editor"()) AND ("code" IS NULL))) WITH CHECK ((("public"."current_member_is_admin"() OR "public"."current_member_is_owner_editor"()) AND ("code" IS NULL)));



ALTER TABLE "public"."financial_transactions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "financial_transactions_insert_editors" ON "public"."financial_transactions" FOR INSERT WITH CHECK ((("public"."current_member_is_admin"() OR "public"."current_member_is_owner_editor"()) AND ("source" = 'manual'::"text") AND ("rental_id" IS NULL) AND ("transaction_date" IS NOT NULL) AND ("recorded_by_member_id" = "public"."current_member_id"()) AND (("owner_id" IS NULL) OR (EXISTS ( SELECT 1
   FROM "public"."members" "eligible_owner"
  WHERE (("eligible_owner"."id" = "financial_transactions"."owner_id") AND ("eligible_owner"."role" = 'owner'::"text") AND ("eligible_owner"."is_allowed" = true))))) AND (("contribution_schedule_id" IS NULL) OR (EXISTS ( SELECT 1
   FROM "public"."owner_contribution_schedules" "schedule"
  WHERE (("schedule"."id" = "financial_transactions"."contribution_schedule_id") AND ("schedule"."owner_id" = "financial_transactions"."owner_id"))))) AND (EXISTS ( SELECT 1
   FROM "public"."financial_categories" "category"
  WHERE (("category"."id" = "financial_transactions"."category_id") AND ("category"."transaction_type" = "financial_transactions"."transaction_type") AND ("category"."is_active" = true) AND ("category"."code" IS DISTINCT FROM 'rentals'::"text"))))));



CREATE POLICY "financial_transactions_select_owners_admins" ON "public"."financial_transactions" FOR SELECT USING (("public"."current_member_is_allowed"() AND ("public"."current_member_role"() = ANY (ARRAY['admin'::"text", 'owner'::"text"]))));



CREATE POLICY "financial_transactions_update_editors" ON "public"."financial_transactions" FOR UPDATE USING ((("public"."current_member_is_admin"() OR "public"."current_member_is_owner_editor"()) AND ("source" = 'manual'::"text") AND ("rental_id" IS NULL))) WITH CHECK ((("public"."current_member_is_admin"() OR "public"."current_member_is_owner_editor"()) AND ("source" = 'manual'::"text") AND ("rental_id" IS NULL) AND ("transaction_date" IS NOT NULL) AND (("contribution_schedule_id" IS NULL) OR (EXISTS ( SELECT 1
   FROM "public"."owner_contribution_schedules" "schedule"
  WHERE (("schedule"."id" = "financial_transactions"."contribution_schedule_id") AND ("schedule"."owner_id" = "financial_transactions"."owner_id"))))) AND (EXISTS ( SELECT 1
   FROM "public"."financial_categories" "category"
  WHERE (("category"."id" = "financial_transactions"."category_id") AND ("category"."transaction_type" = "financial_transactions"."transaction_type") AND ("category"."code" IS DISTINCT FROM 'rentals'::"text"))))));



ALTER TABLE "public"."members" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "members_admin_delete" ON "public"."members" FOR DELETE USING ("public"."current_member_is_admin"());



CREATE POLICY "members_admin_insert" ON "public"."members" FOR INSERT WITH CHECK ("public"."current_member_is_admin"());



CREATE POLICY "members_admin_update" ON "public"."members" FOR UPDATE USING ("public"."current_member_is_admin"()) WITH CHECK ("public"."current_member_is_admin"());



CREATE POLICY "members_insert_own_bootstrap_row" ON "public"."members" FOR INSERT WITH CHECK ((("auth"."role"() = 'authenticated'::"text") AND ("auth_user_id" = "auth"."uid"()) AND ("public"."current_auth_email"() IS NOT NULL) AND ("lower"("email") = "public"."current_auth_email"()) AND ("is_allowed" = false) AND ("role" = 'sub_member'::"text") AND ("is_editor" = false) AND ("owner_id" IS NULL)));



CREATE POLICY "members_owner_editor_delete_non_admin" ON "public"."members" FOR DELETE USING (("public"."current_member_is_owner_editor"() AND ("role" <> 'admin'::"text")));



CREATE POLICY "members_owner_editor_insert_non_admin" ON "public"."members" FOR INSERT WITH CHECK (("public"."current_member_is_owner_editor"() AND ("role" = 'sub_member'::"text") AND ("is_editor" = false) AND ("is_allowed" = false)));



CREATE POLICY "members_owner_editor_update_non_admin" ON "public"."members" FOR UPDATE USING (("public"."current_member_is_owner_editor"() AND ("role" <> 'admin'::"text"))) WITH CHECK (("public"."current_member_is_owner_editor"() AND "public"."owner_editor_member_update_is_safe"("id", "role", "is_allowed", "email", "auth_user_id", "is_editor")));



CREATE POLICY "members_owner_insert_own_sub_member" ON "public"."members" FOR INSERT WITH CHECK (("public"."current_member_is_allowed"() AND ("public"."current_member_role"() = 'owner'::"text") AND ("role" = 'sub_member'::"text") AND ("owner_id" = "public"."current_member_id"()) AND ("is_allowed" = false) AND ("is_editor" = false)));



CREATE POLICY "members_select_allowed_users" ON "public"."members" FOR SELECT USING ("public"."current_member_is_allowed"());



CREATE POLICY "members_select_own_bootstrap_row" ON "public"."members" FOR SELECT USING ("public"."is_current_user_member_row"("auth_user_id", "email"));



CREATE POLICY "members_update_own_metadata" ON "public"."members" FOR UPDATE USING ("public"."is_current_user_member_row"("auth_user_id", "email")) WITH CHECK ("public"."member_self_metadata_update_is_safe"("id", "auth_user_id", "email", "is_allowed", "label", "first_name", "last_name", "role", "owner_id", "is_editor", "address"));



ALTER TABLE "public"."notification_outbox" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."owner_contribution_schedules" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "owner_contribution_schedules_delete_unrecorded_editors" ON "public"."owner_contribution_schedules" FOR DELETE USING ((("public"."current_member_is_admin"() OR "public"."current_member_is_owner_editor"()) AND (NOT (EXISTS ( SELECT 1
   FROM "public"."financial_transactions"
  WHERE ("financial_transactions"."contribution_schedule_id" = "owner_contribution_schedules"."id"))))));



CREATE POLICY "owner_contribution_schedules_insert_editors" ON "public"."owner_contribution_schedules" FOR INSERT WITH CHECK ((("public"."current_member_is_admin"() OR "public"."current_member_is_owner_editor"()) AND ("created_by_member_id" = "public"."current_member_id"()) AND (EXISTS ( SELECT 1
   FROM "public"."members" "eligible_owner"
  WHERE (("eligible_owner"."id" = "owner_contribution_schedules"."owner_id") AND ("eligible_owner"."role" = 'owner'::"text") AND ("eligible_owner"."is_allowed" = true))))));



CREATE POLICY "owner_contribution_schedules_select_owners_admins" ON "public"."owner_contribution_schedules" FOR SELECT USING (("public"."current_member_is_allowed"() AND ("public"."current_member_role"() = ANY (ARRAY['admin'::"text", 'owner'::"text"]))));



CREATE POLICY "owner_contribution_schedules_update_editors" ON "public"."owner_contribution_schedules" FOR UPDATE USING (("public"."current_member_is_admin"() OR "public"."current_member_is_owner_editor"())) WITH CHECK ((("public"."current_member_is_admin"() OR "public"."current_member_is_owner_editor"()) AND (("is_active" = false) OR (EXISTS ( SELECT 1
   FROM "public"."members" "eligible_owner"
  WHERE (("eligible_owner"."id" = "owner_contribution_schedules"."owner_id") AND ("eligible_owner"."role" = 'owner'::"text") AND ("eligible_owner"."is_allowed" = true)))))));



ALTER TABLE "public"."public_page" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."public_page_images" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "public_page_images_delete_owners" ON "public"."public_page_images" FOR DELETE USING (("public"."current_member_is_allowed"() AND ("public"."current_member_role"() = ANY (ARRAY['admin'::"text", 'owner'::"text"]))));



CREATE POLICY "public_page_images_insert_owners" ON "public"."public_page_images" FOR INSERT WITH CHECK (("public"."current_member_is_allowed"() AND ("public"."current_member_role"() = ANY (ARRAY['admin'::"text", 'owner'::"text"]))));



CREATE POLICY "public_page_images_select_all" ON "public"."public_page_images" FOR SELECT USING (true);



CREATE POLICY "public_page_images_update_owners" ON "public"."public_page_images" FOR UPDATE USING (("public"."current_member_is_allowed"() AND ("public"."current_member_role"() = ANY (ARRAY['admin'::"text", 'owner'::"text"])))) WITH CHECK (("public"."current_member_is_allowed"() AND ("public"."current_member_role"() = ANY (ARRAY['admin'::"text", 'owner'::"text"]))));



CREATE POLICY "public_page_select_all" ON "public"."public_page" FOR SELECT USING (true);



CREATE POLICY "public_page_update_owners" ON "public"."public_page" FOR UPDATE USING (("public"."current_member_is_allowed"() AND ("public"."current_member_role"() = ANY (ARRAY['admin'::"text", 'owner'::"text"])))) WITH CHECK (("public"."current_member_is_allowed"() AND ("public"."current_member_role"() = ANY (ARRAY['admin'::"text", 'owner'::"text"]))));



ALTER TABLE "public"."push_subscriptions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."rentals" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "rentals_admin_delete" ON "public"."rentals" FOR DELETE USING ("public"."current_member_is_admin"());



CREATE POLICY "rentals_admin_insert" ON "public"."rentals" FOR INSERT WITH CHECK ("public"."current_member_is_admin"());



CREATE POLICY "rentals_admin_update" ON "public"."rentals" FOR UPDATE USING ("public"."current_member_is_admin"()) WITH CHECK ("public"."current_member_is_admin"());



CREATE POLICY "rentals_owner_delete_own_scope" ON "public"."rentals" FOR DELETE USING (("public"."current_member_is_allowed"() AND ("public"."current_member_role"() = 'owner'::"text") AND ("public"."current_member_is_editor"() OR (("owner_id" = "public"."current_member_id"()) AND (NOT "is_paid") AND ("status" <> 'completed'::"text")))));



CREATE POLICY "rentals_owner_editor_insert_own_scope" ON "public"."rentals" FOR INSERT WITH CHECK ("public"."current_member_is_owner_editor"());



CREATE POLICY "rentals_owner_editor_update_own_scope" ON "public"."rentals" FOR UPDATE USING ("public"."current_member_is_owner_editor"()) WITH CHECK ("public"."current_member_is_owner_editor"());



CREATE POLICY "rentals_owner_insert_own_scope" ON "public"."rentals" FOR INSERT WITH CHECK (("public"."current_member_is_allowed"() AND ("public"."current_member_role"() = 'owner'::"text") AND (NOT "public"."current_member_is_editor"()) AND ("owner_id" = "public"."current_member_id"()) AND (("sub_member_id" IS NULL) OR (EXISTS ( SELECT 1
   FROM "public"."members" "m"
  WHERE (("m"."id" = "rentals"."sub_member_id") AND ("m"."role" = 'sub_member'::"text") AND ("m"."owner_id" = "public"."current_member_id"()))))) AND "public"."restricted_rental_insert_is_safe"("start_date", "end_date", "guest_count", "price", "status", "electricity_cost", "total_price", "actual_start_date", "actual_end_date", "is_paid")));



CREATE POLICY "rentals_owner_update_own_scope" ON "public"."rentals" FOR UPDATE USING (("public"."current_member_is_allowed"() AND ("public"."current_member_role"() = 'owner'::"text") AND (NOT "public"."current_member_is_editor"()) AND ("owner_id" = "public"."current_member_id"()))) WITH CHECK (("public"."current_member_is_allowed"() AND ("public"."current_member_role"() = 'owner'::"text") AND (NOT "public"."current_member_is_editor"()) AND ("owner_id" = "public"."current_member_id"()) AND "public"."restricted_rental_update_is_safe"("id", "start_date", "end_date", "guest_count", "owner_id", "sub_member_id", "price", "status", "electricity_cost", "total_price", "actual_start_date", "actual_end_date", "is_paid")));



CREATE POLICY "rentals_select_allowed_users" ON "public"."rentals" FOR SELECT USING ("public"."current_member_is_allowed"());



CREATE POLICY "rentals_sub_member_delete_own_scope" ON "public"."rentals" FOR DELETE USING (("public"."current_member_is_allowed"() AND ("public"."current_member_role"() = 'sub_member'::"text") AND ("sub_member_id" = "public"."current_member_id"()) AND (NOT "is_paid") AND ("status" <> 'completed'::"text")));



CREATE POLICY "rentals_sub_member_insert_own_scope" ON "public"."rentals" FOR INSERT WITH CHECK (("public"."current_member_is_allowed"() AND ("public"."current_member_role"() = 'sub_member'::"text") AND ("sub_member_id" = "public"."current_member_id"()) AND ("owner_id" = "public"."current_member_owner_id"()) AND "public"."restricted_rental_insert_is_safe"("start_date", "end_date", "guest_count", "price", "status", "electricity_cost", "total_price", "actual_start_date", "actual_end_date", "is_paid")));



CREATE POLICY "rentals_sub_member_update_own_scope" ON "public"."rentals" FOR UPDATE USING (("public"."current_member_is_allowed"() AND ("public"."current_member_role"() = 'sub_member'::"text") AND ("sub_member_id" = "public"."current_member_id"()))) WITH CHECK (("public"."current_member_is_allowed"() AND ("public"."current_member_role"() = 'sub_member'::"text") AND ("sub_member_id" = "public"."current_member_id"()) AND ("owner_id" = "public"."current_member_owner_id"()) AND "public"."restricted_rental_update_is_safe"("id", "start_date", "end_date", "guest_count", "owner_id", "sub_member_id", "price", "status", "electricity_cost", "total_price", "actual_start_date", "actual_end_date", "is_paid")));



ALTER TABLE "public"."user_notifications" ENABLE ROW LEVEL SECURITY;




ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";









GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";






















































































































































GRANT ALL ON FUNCTION "public"."auto_rental_price"("calc_start_date" timestamp with time zone, "calc_end_date" timestamp with time zone, "calc_guest_count" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."auto_rental_price"("calc_start_date" timestamp with time zone, "calc_end_date" timestamp with time zone, "calc_guest_count" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."auto_rental_price"("calc_start_date" timestamp with time zone, "calc_end_date" timestamp with time zone, "calc_guest_count" integer) TO "service_role";



GRANT ALL ON TABLE "public"."notification_outbox" TO "service_role";



REVOKE ALL ON FUNCTION "public"."claim_notification_outbox"("batch_size" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."claim_notification_outbox"("batch_size" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."current_auth_email"() TO "anon";
GRANT ALL ON FUNCTION "public"."current_auth_email"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."current_auth_email"() TO "service_role";



GRANT ALL ON FUNCTION "public"."current_member_id"() TO "anon";
GRANT ALL ON FUNCTION "public"."current_member_id"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."current_member_id"() TO "service_role";



GRANT ALL ON FUNCTION "public"."current_member_is_admin"() TO "anon";
GRANT ALL ON FUNCTION "public"."current_member_is_admin"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."current_member_is_admin"() TO "service_role";



GRANT ALL ON FUNCTION "public"."current_member_is_allowed"() TO "anon";
GRANT ALL ON FUNCTION "public"."current_member_is_allowed"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."current_member_is_allowed"() TO "service_role";



GRANT ALL ON FUNCTION "public"."current_member_is_editor"() TO "anon";
GRANT ALL ON FUNCTION "public"."current_member_is_editor"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."current_member_is_editor"() TO "service_role";



GRANT ALL ON FUNCTION "public"."current_member_is_owner_editor"() TO "anon";
GRANT ALL ON FUNCTION "public"."current_member_is_owner_editor"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."current_member_is_owner_editor"() TO "service_role";



GRANT ALL ON FUNCTION "public"."current_member_owner_id"() TO "anon";
GRANT ALL ON FUNCTION "public"."current_member_owner_id"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."current_member_owner_id"() TO "service_role";



GRANT ALL ON FUNCTION "public"."current_member_role"() TO "anon";
GRANT ALL ON FUNCTION "public"."current_member_role"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."current_member_role"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."enqueue_rental_notification"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."enqueue_rental_notification"() TO "service_role";



GRANT ALL ON FUNCTION "public"."feedback_message_parent_is_top_level"() TO "anon";
GRANT ALL ON FUNCTION "public"."feedback_message_parent_is_top_level"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."feedback_message_parent_is_top_level"() TO "service_role";



GRANT ALL ON FUNCTION "public"."financial_payment_date_from_notes"("note_text" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."financial_payment_date_from_notes"("note_text" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."financial_payment_date_from_notes"("note_text" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."guard_financial_category_identity"() TO "anon";
GRANT ALL ON FUNCTION "public"."guard_financial_category_identity"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."guard_financial_category_identity"() TO "service_role";



GRANT ALL ON FUNCTION "public"."guard_owner_contribution_schedule_deactivation"() TO "anon";
GRANT ALL ON FUNCTION "public"."guard_owner_contribution_schedule_deactivation"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."guard_owner_contribution_schedule_deactivation"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."guard_owner_contribution_schedule_history"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."guard_owner_contribution_schedule_history"() TO "service_role";



GRANT ALL ON FUNCTION "public"."is_current_user_member_row"("target_auth_user_id" "uuid", "target_email" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."is_current_user_member_row"("target_auth_user_id" "uuid", "target_email" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_current_user_member_row"("target_auth_user_id" "uuid", "target_email" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."member_self_metadata_update_is_safe"("target_id" "uuid", "new_auth_user_id" "uuid", "new_email" "text", "new_is_allowed" boolean, "new_label" "text", "new_first_name" "text", "new_last_name" "text", "new_role" "text", "new_owner_id" "uuid", "new_is_editor" boolean, "new_address" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."member_self_metadata_update_is_safe"("target_id" "uuid", "new_auth_user_id" "uuid", "new_email" "text", "new_is_allowed" boolean, "new_label" "text", "new_first_name" "text", "new_last_name" "text", "new_role" "text", "new_owner_id" "uuid", "new_is_editor" boolean, "new_address" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."member_self_metadata_update_is_safe"("target_id" "uuid", "new_auth_user_id" "uuid", "new_email" "text", "new_is_allowed" boolean, "new_label" "text", "new_first_name" "text", "new_last_name" "text", "new_role" "text", "new_owner_id" "uuid", "new_is_editor" boolean, "new_address" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."owner_editor_member_update_is_safe"("target_id" "uuid", "new_role" "text", "new_is_allowed" boolean, "new_email" "text", "new_auth_user_id" "uuid", "new_is_editor" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."owner_editor_member_update_is_safe"("target_id" "uuid", "new_role" "text", "new_is_allowed" boolean, "new_email" "text", "new_auth_user_id" "uuid", "new_is_editor" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."owner_editor_member_update_is_safe"("target_id" "uuid", "new_role" "text", "new_is_allowed" boolean, "new_email" "text", "new_auth_user_id" "uuid", "new_is_editor" boolean) TO "service_role";



GRANT ALL ON FUNCTION "public"."prevent_overlapping_owner_contribution_schedules"() TO "anon";
GRANT ALL ON FUNCTION "public"."prevent_overlapping_owner_contribution_schedules"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."prevent_overlapping_owner_contribution_schedules"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."purge_push_subscriptions_of_revoked_member"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."purge_push_subscriptions_of_revoked_member"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."reset_total_on_restricted_stay_change"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."reset_total_on_restricted_stay_change"() TO "service_role";



GRANT ALL ON FUNCTION "public"."restricted_rental_insert_is_safe"("new_start_date" timestamp with time zone, "new_end_date" timestamp with time zone, "new_guest_count" integer, "new_price" numeric, "new_status" "text", "new_electricity_cost" numeric, "new_total_price" numeric, "new_actual_start_date" timestamp with time zone, "new_actual_end_date" timestamp with time zone, "new_is_paid" boolean) TO "anon";
GRANT ALL ON FUNCTION "public"."restricted_rental_insert_is_safe"("new_start_date" timestamp with time zone, "new_end_date" timestamp with time zone, "new_guest_count" integer, "new_price" numeric, "new_status" "text", "new_electricity_cost" numeric, "new_total_price" numeric, "new_actual_start_date" timestamp with time zone, "new_actual_end_date" timestamp with time zone, "new_is_paid" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."restricted_rental_insert_is_safe"("new_start_date" timestamp with time zone, "new_end_date" timestamp with time zone, "new_guest_count" integer, "new_price" numeric, "new_status" "text", "new_electricity_cost" numeric, "new_total_price" numeric, "new_actual_start_date" timestamp with time zone, "new_actual_end_date" timestamp with time zone, "new_is_paid" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."restricted_rental_update_is_safe"("target_id" "uuid", "new_start_date" timestamp with time zone, "new_end_date" timestamp with time zone, "new_guest_count" integer, "new_owner_id" "uuid", "new_sub_member_id" "uuid", "new_price" numeric, "new_status" "text", "new_electricity_cost" numeric, "new_total_price" numeric, "new_actual_start_date" timestamp with time zone, "new_actual_end_date" timestamp with time zone, "new_is_paid" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."restricted_rental_update_is_safe"("target_id" "uuid", "new_start_date" timestamp with time zone, "new_end_date" timestamp with time zone, "new_guest_count" integer, "new_owner_id" "uuid", "new_sub_member_id" "uuid", "new_price" numeric, "new_status" "text", "new_electricity_cost" numeric, "new_total_price" numeric, "new_actual_start_date" timestamp with time zone, "new_actual_end_date" timestamp with time zone, "new_is_paid" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."restricted_rental_update_is_safe"("target_id" "uuid", "new_start_date" timestamp with time zone, "new_end_date" timestamp with time zone, "new_guest_count" integer, "new_owner_id" "uuid", "new_sub_member_id" "uuid", "new_price" numeric, "new_status" "text", "new_electricity_cost" numeric, "new_total_price" numeric, "new_actual_start_date" timestamp with time zone, "new_actual_end_date" timestamp with time zone, "new_is_paid" boolean) TO "service_role";



GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "anon";
GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."sync_rental_financial_transaction"() TO "anon";
GRANT ALL ON FUNCTION "public"."sync_rental_financial_transaction"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."sync_rental_financial_transaction"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."validate_financial_transaction_category"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."validate_financial_transaction_category"() TO "service_role";



GRANT ALL ON FUNCTION "public"."validate_financial_transaction_owner"() TO "anon";
GRANT ALL ON FUNCTION "public"."validate_financial_transaction_owner"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."validate_financial_transaction_owner"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."void_rental_income_on_removal"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."void_rental_income_on_removal"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."void_rental_income_on_removal"() TO "service_role";


















GRANT ALL ON TABLE "public"."feedback_messages" TO "anon";
GRANT ALL ON TABLE "public"."feedback_messages" TO "authenticated";
GRANT ALL ON TABLE "public"."feedback_messages" TO "service_role";



GRANT ALL ON TABLE "public"."feedback_votes" TO "anon";
GRANT ALL ON TABLE "public"."feedback_votes" TO "authenticated";
GRANT ALL ON TABLE "public"."feedback_votes" TO "service_role";



GRANT ALL ON TABLE "public"."financial_categories" TO "anon";
GRANT ALL ON TABLE "public"."financial_categories" TO "authenticated";
GRANT ALL ON TABLE "public"."financial_categories" TO "service_role";



GRANT ALL ON TABLE "public"."financial_transactions" TO "anon";
GRANT ALL ON TABLE "public"."financial_transactions" TO "authenticated";
GRANT ALL ON TABLE "public"."financial_transactions" TO "service_role";



GRANT ALL ON TABLE "public"."members" TO "anon";
GRANT ALL ON TABLE "public"."members" TO "authenticated";
GRANT ALL ON TABLE "public"."members" TO "service_role";



GRANT ALL ON SEQUENCE "public"."notification_outbox_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."notification_outbox_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."notification_outbox_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."owner_contribution_schedules" TO "anon";
GRANT ALL ON TABLE "public"."owner_contribution_schedules" TO "authenticated";
GRANT ALL ON TABLE "public"."owner_contribution_schedules" TO "service_role";



GRANT ALL ON TABLE "public"."public_page" TO "anon";
GRANT ALL ON TABLE "public"."public_page" TO "authenticated";
GRANT ALL ON TABLE "public"."public_page" TO "service_role";



GRANT ALL ON TABLE "public"."public_page_images" TO "anon";
GRANT ALL ON TABLE "public"."public_page_images" TO "authenticated";
GRANT ALL ON TABLE "public"."public_page_images" TO "service_role";



GRANT ALL ON TABLE "public"."push_subscriptions" TO "anon";
GRANT ALL ON TABLE "public"."push_subscriptions" TO "authenticated";
GRANT ALL ON TABLE "public"."push_subscriptions" TO "service_role";



GRANT ALL ON TABLE "public"."rentals" TO "anon";
GRANT ALL ON TABLE "public"."rentals" TO "authenticated";
GRANT ALL ON TABLE "public"."rentals" TO "service_role";



GRANT ALL ON TABLE "public"."user_notifications" TO "anon";
GRANT ALL ON TABLE "public"."user_notifications" TO "authenticated";
GRANT ALL ON TABLE "public"."user_notifications" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";


-- ============================================================
-- Storage : bucket et policies de la page publique
-- (le dump exclut le schéma storage : section reconstituée depuis pg_policies)
-- ============================================================

-- Limites (5 Mo, images uniquement) : migration 20261210180000_harden_guard_functions_and_image_bucket.sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('public-page-images', 'public-page-images', true, 5242880, array['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

create policy "Owners can delete public page images"
on storage.objects
as permissive
for delete
to public
using (((bucket_id = 'public-page-images'::text) AND public.current_member_is_allowed() AND (public.current_member_role() = ANY (ARRAY['admin'::text, 'owner'::text]))));

create policy "Owners can upload public page images"
on storage.objects
as permissive
for insert
to public
with check (((bucket_id = 'public-page-images'::text) AND public.current_member_is_allowed() AND (public.current_member_role() = ANY (ARRAY['admin'::text, 'owner'::text]))));

create policy "Public page images accessible to all"
on storage.objects
as permissive
for select
to public
using ((bucket_id = 'public-page-images'::text));

