-- ROADMAP DATA-08 + décision D3 (10/12/2026).
-- 1. Supprimer une location annule (voided_at) ses revenus dans les Finances :
--    avant, la FK « on delete set null » laissait un revenu actif, orphelin et non modifiable.
-- 2. Refuser une location payée la repasse « non payée » et annule ses revenus.
-- 3. Seuls les admins et validateurs suppriment une location payée ou terminée ;
--    membres et propriétaires non validateurs peuvent toujours annuler leurs demandes non payées.

-- 1 + 2. Annulation des revenus liés --------------------------------------------

create or replace function public.void_rental_income_on_removal()
  returns trigger
  language plpgsql
  security definer
  set search_path to 'public'
as $$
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

revoke all on function public.void_rental_income_on_removal() from public, anon;

-- BEFORE DELETE : s'exécute avant que la FK ne détache les transactions (rental_id → null).
create trigger trg_void_rental_income_on_delete
  before delete on public.rentals
  for each row execute function public.void_rental_income_on_removal();

create trigger trg_void_rental_income_on_reject
  before update of status on public.rentals
  for each row execute function public.void_rental_income_on_removal();

-- 3. Suppression réservée aux validateurs pour une location payée ou terminée ------

drop policy if exists "rentals_owner_delete_own_scope" on public.rentals;

create policy "rentals_owner_delete_own_scope" on public.rentals
  for delete
  using (
    public.current_member_is_allowed()
    and public.current_member_role() = 'owner'
    and (
      public.current_member_is_editor()
      or (owner_id = public.current_member_id() and not is_paid and status <> 'completed')
    )
  );

drop policy if exists "rentals_sub_member_delete_own_scope" on public.rentals;

create policy "rentals_sub_member_delete_own_scope" on public.rentals
  for delete
  using (
    public.current_member_is_allowed()
    and public.current_member_role() = 'sub_member'
    and sub_member_id = public.current_member_id()
    and not is_paid
    and status <> 'completed'
  );
