-- AUDIT I3 et I4, ROADMAP DATA-13 (décision D8).
--
-- 1. Un profil non validateur ne modifie plus que les notes d'une location terminée ou payée.
-- 2. S'il change les dates ou le nombre de personnes, un total déjà enregistré est vidé : le
--    montant dû redevient « tarif + électricité » au lieu de garder l'ancien total.
-- 3. Une catégorie désactivée ou un propriétaire dont l'accès est retiré ne bloquent plus la
--    correction, l'annulation ni le détachement des mouvements existants. Ils restent refusés
--    pour un nouveau mouvement, ou si on les choisit en modifiant un mouvement.
-- 4. L'échéancier d'un propriétaire dont l'accès est retiré peut être arrêté.
--
-- Aucune donnée existante n'est modifiée. Compatible avec les versions 0.3.124 et suivantes
-- de l'application. Peut être rejouée sans effet.

-- ------------------------------------------------------------
-- 1. Locations : garde des profils non validateurs
-- ------------------------------------------------------------

create or replace function public.restricted_rental_update_is_safe(
  target_id uuid,
  new_start_date timestamp with time zone,
  new_end_date timestamp with time zone,
  new_guest_count integer,
  new_owner_id uuid,
  new_sub_member_id uuid,
  new_price numeric,
  new_status text,
  new_electricity_cost numeric,
  new_total_price numeric,
  new_actual_start_date timestamp with time zone,
  new_actual_end_date timestamp with time zone,
  new_is_paid boolean
) returns boolean
  language plpgsql stable security definer
  set search_path to 'public'
as $$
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

-- ------------------------------------------------------------
-- 2. Locations : total périmé
-- ------------------------------------------------------------

create or replace function public.reset_total_on_restricted_stay_change() returns trigger
  language plpgsql
  set search_path to 'public'
as $$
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

revoke all on function public.reset_total_on_restricted_stay_change() from public, anon, authenticated;

create or replace trigger trg_rentals_reset_total
  before update of start_date, end_date, guest_count on public.rentals
  for each row execute function public.reset_total_on_restricted_stay_change();

-- ------------------------------------------------------------
-- 3. Mouvements : propriétaire et catégorie contrôlés seulement quand ils changent
-- ------------------------------------------------------------

create or replace function public.validate_financial_transaction_owner() returns trigger
  language plpgsql
  set search_path to 'public'
as $$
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

create or replace function public.validate_financial_transaction_category() returns trigger
  language plpgsql
  set search_path to 'public'
as $$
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

revoke all on function public.validate_financial_transaction_category() from public, anon, authenticated;

create or replace trigger trg_financial_transactions_validate_category
  before update of category_id on public.financial_transactions
  for each row execute function public.validate_financial_transaction_category();

-- La policy ne voit pas l'ancienne ligne : « propriétaire autorisé » et « catégorie active »
-- sont vérifiés par les triggers ci-dessus. La policy de création garde les deux contrôles.
drop policy if exists "financial_transactions_update_editors" on public.financial_transactions;
create policy "financial_transactions_update_editors" on public.financial_transactions
  for update
  using (
    (public.current_member_is_admin() or public.current_member_is_owner_editor())
    and source = 'manual'
    and rental_id is null
  )
  with check (
    (public.current_member_is_admin() or public.current_member_is_owner_editor())
    and source = 'manual'
    and rental_id is null
    and transaction_date is not null
    and (
      contribution_schedule_id is null
      or exists (
        select 1
        from public.owner_contribution_schedules schedule
        where schedule.id = financial_transactions.contribution_schedule_id
          and schedule.owner_id = financial_transactions.owner_id
      )
    )
    and exists (
      select 1
      from public.financial_categories category
      where category.id = financial_transactions.category_id
        and category.transaction_type = financial_transactions.transaction_type
        and category.code is distinct from 'rentals'
    )
  );

-- ------------------------------------------------------------
-- 4. Échéanciers : l'arrêt reste possible si le propriétaire n'est plus autorisé
-- ------------------------------------------------------------

drop policy if exists "owner_contribution_schedules_update_editors" on public.owner_contribution_schedules;
create policy "owner_contribution_schedules_update_editors" on public.owner_contribution_schedules
  for update
  using (public.current_member_is_admin() or public.current_member_is_owner_editor())
  with check (
    (public.current_member_is_admin() or public.current_member_is_owner_editor())
    and (
      is_active = false
      or exists (
        select 1
        from public.members eligible_owner
        where eligible_owner.id = owner_contribution_schedules.owner_id
          and eligible_owner.role = 'owner'
          and eligible_owner.is_allowed = true
      )
    )
  );
