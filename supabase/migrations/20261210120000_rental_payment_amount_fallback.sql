-- ROADMAP DATA-01 : un paiement de location ne doit plus être enregistré à 0 €
-- quand le total final n'a pas été saisi. Le trigger reprend alors le tarif de la
-- location + l'électricité. Seule la ligne de calcul de total_amount change.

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
  select id
  into location_category_id
  from public.financial_categories
  where transaction_type = 'income'
    and lower(name) = lower('Locations')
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
