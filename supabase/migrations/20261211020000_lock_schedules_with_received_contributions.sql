-- ROADMAP FIN-03 : modifier un échéancier de versements déjà utilisé réécrivait l'historique.
--
-- Les versements reçus sont rattachés à une échéance par `contribution_schedule_id` et
-- `contribution_due_date`. Changer le propriétaire, le montant, la fréquence, le jour ou la
-- date de début d'un échéancier qui a déjà reçu des versements détachait ces versements de
-- leur échéance, ou changeait après coup le montant attendu.
--
-- Une fois un versement reçu (non annulé), ces champs sont figés. La date de fin reste
-- modifiable, sans pouvoir précéder la dernière échéance payée. Pour changer de montant ou
-- de rythme : arrêter l'échéancier et en créer un nouveau. L'arrêt et la réactivation
-- (`is_active`, `deactivated_at`) restent possibles.
-- L'app applique la même règle (`OwnerContributionScheduleModal`, `getLatestReceivedDueDates`).

create or replace function public.guard_owner_contribution_schedule_history()
returns trigger
  language plpgsql
  security definer
  set search_path to 'public'
as $$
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

revoke execute on function public.guard_owner_contribution_schedule_history() from public, anon, authenticated;

drop trigger if exists trg_owner_contribution_schedules_guard_history on public.owner_contribution_schedules;
create trigger trg_owner_contribution_schedules_guard_history
  before update on public.owner_contribution_schedules
  for each row execute function public.guard_owner_contribution_schedule_history();
