-- ROADMAP FIN-01 : identifiant stable (`code`) des catégories système utilisées par le code.
-- « Locations » (paiements des locations, créés par trigger) et « Versements des propriétaires »
-- étaient retrouvées par leur nom dans le trigger de paiement, les policies et l'application.
-- Elles portent désormais un code fixe ; leur nom n'a plus d'importance technique.
-- Compatible avec l'application déjà en ligne : les noms ne changent pas.

alter table public.financial_categories add column if not exists code text;

update public.financial_categories
set code = 'rentals'
where transaction_type = 'income'
  and lower(trim(name)) = lower('Locations');

update public.financial_categories
set code = 'owner_contributions'
where transaction_type = 'income'
  and lower(trim(name)) = lower('Versements des propriétaires');

do $$
begin
  if (select count(*) from public.financial_categories where code = 'rentals') <> 1
    or (select count(*) from public.financial_categories where code = 'owner_contributions') <> 1 then
    raise exception 'Catégories « Locations » ou « Versements des propriétaires » introuvables : migration annulée.';
  end if;
end;
$$;

alter table public.financial_categories
  add constraint financial_categories_code_check
  check (code is null or (transaction_type = 'income' and code in ('rentals', 'owner_contributions')));

create unique index financial_categories_code_unique_idx
  on public.financial_categories (code)
  where code is not null;

-- Le code, comme le type et le statut système, ne change plus une fois posé.
create or replace function public.guard_financial_category_identity()
returns trigger
language plpgsql
as $$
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

drop trigger if exists trg_financial_categories_guard_identity on public.financial_categories;
create trigger trg_financial_categories_guard_identity
before update of id, transaction_type, is_system, code on public.financial_categories
for each row
execute function public.guard_financial_category_identity();

-- Catégories : une catégorie à code ne se crée ni ne se modifie depuis l'application
-- (même règle qu'avant, qui reposait sur les noms).
drop policy if exists "financial_categories_insert_editors" on public.financial_categories;
create policy "financial_categories_insert_editors" on public.financial_categories
for insert
with check (
  (public.current_member_is_admin() or public.current_member_is_owner_editor())
  and is_system = false
  and code is null
  and created_by_member_id = public.current_member_id()
);

drop policy if exists "financial_categories_update_editors" on public.financial_categories;
create policy "financial_categories_update_editors" on public.financial_categories
for update
using ((public.current_member_is_admin() or public.current_member_is_owner_editor()) and code is null)
with check ((public.current_member_is_admin() or public.current_member_is_owner_editor()) and code is null);

-- Mouvements saisis à la main : jamais dans la catégorie des paiements de location.
drop policy if exists "financial_transactions_insert_editors" on public.financial_transactions;
CREATE POLICY "financial_transactions_insert_editors" ON "public"."financial_transactions" FOR INSERT WITH CHECK ((("public"."current_member_is_admin"() OR "public"."current_member_is_owner_editor"()) AND ("source" = 'manual'::"text") AND ("rental_id" IS NULL) AND ("transaction_date" IS NOT NULL) AND ("recorded_by_member_id" = "public"."current_member_id"()) AND (("owner_id" IS NULL) OR (EXISTS ( SELECT 1
   FROM "public"."members" "eligible_owner"
  WHERE (("eligible_owner"."id" = "financial_transactions"."owner_id") AND ("eligible_owner"."role" = 'owner'::"text") AND ("eligible_owner"."is_allowed" = true))))) AND (("contribution_schedule_id" IS NULL) OR (EXISTS ( SELECT 1
   FROM "public"."owner_contribution_schedules" "schedule"
  WHERE (("schedule"."id" = "financial_transactions"."contribution_schedule_id") AND ("schedule"."owner_id" = "financial_transactions"."owner_id"))))) AND (EXISTS ( SELECT 1
   FROM "public"."financial_categories" "category"
  WHERE (("category"."id" = "financial_transactions"."category_id") AND ("category"."transaction_type" = "financial_transactions"."transaction_type") AND ("category"."is_active" = true) AND ("category"."code" IS DISTINCT FROM 'rentals'::"text"))))));

drop policy if exists "financial_transactions_update_editors" on public.financial_transactions;
CREATE POLICY "financial_transactions_update_editors" ON "public"."financial_transactions" FOR UPDATE USING ((("public"."current_member_is_admin"() OR "public"."current_member_is_owner_editor"()) AND ("source" = 'manual'::"text") AND ("rental_id" IS NULL))) WITH CHECK ((("public"."current_member_is_admin"() OR "public"."current_member_is_owner_editor"()) AND ("source" = 'manual'::"text") AND ("rental_id" IS NULL) AND ("transaction_date" IS NOT NULL) AND (("owner_id" IS NULL) OR (EXISTS ( SELECT 1
   FROM "public"."members" "eligible_owner"
  WHERE (("eligible_owner"."id" = "financial_transactions"."owner_id") AND ("eligible_owner"."role" = 'owner'::"text") AND ("eligible_owner"."is_allowed" = true))))) AND (("contribution_schedule_id" IS NULL) OR (EXISTS ( SELECT 1
   FROM "public"."owner_contribution_schedules" "schedule"
  WHERE (("schedule"."id" = "financial_transactions"."contribution_schedule_id") AND ("schedule"."owner_id" = "financial_transactions"."owner_id"))))) AND (EXISTS ( SELECT 1
   FROM "public"."financial_categories" "category"
  WHERE (("category"."id" = "financial_transactions"."category_id") AND ("category"."transaction_type" = "financial_transactions"."transaction_type") AND ("category"."is_active" = true) AND ("category"."code" IS DISTINCT FROM 'rentals'::"text"))))));

-- Trigger de paiement : catégorie retrouvée par son code.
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
