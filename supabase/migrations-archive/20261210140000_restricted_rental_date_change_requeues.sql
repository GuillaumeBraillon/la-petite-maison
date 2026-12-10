-- ROADMAP DATA-10 (décision D2) : un membre ou un propriétaire non validateur qui
-- déplace les dates d'une location CONFIRMÉE doit la repasser « en attente », pour
-- qu'un validateur la revalide. L'application le fait automatiquement et prévient
-- les validateurs ; la base refuse désormais un déplacement qui la laisserait confirmée.
-- Les admins et validateurs ne passent pas par cette garde.

CREATE OR REPLACE FUNCTION "public"."restricted_rental_update_is_safe"("target_id" "uuid", "new_start_date" timestamp with time zone, "new_end_date" timestamp with time zone, "new_guest_count" integer, "new_owner_id" "uuid", "new_sub_member_id" "uuid", "new_price" numeric, "new_status" "text", "new_electricity_cost" numeric, "new_total_price" numeric, "new_actual_start_date" timestamp with time zone, "new_actual_end_date" timestamp with time zone, "new_is_paid" boolean) RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  current_row public.rentals;
  expected_price numeric;
begin
  select *
  into current_row
  from public.rentals
  where id = target_id
  limit 1;

  if current_row.id is null then
    return false;
  end if;

  expected_price := public.auto_rental_price(
    case
      when current_row.status = 'completed' then coalesce(new_actual_start_date, new_start_date)
      else new_start_date
    end,
    case
      when current_row.status = 'completed' then coalesce(new_actual_end_date, new_end_date)
      else new_end_date
    end,
    new_guest_count
  );

  return (
      new_price is not distinct from expected_price
      or (
        new_price is not distinct from current_row.price
        and new_start_date is not distinct from current_row.start_date
        and new_end_date is not distinct from current_row.end_date
        and new_guest_count is not distinct from current_row.guest_count
      )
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
    and new_total_price is not distinct from current_row.total_price
    and new_actual_start_date is not distinct from current_row.actual_start_date
    and new_actual_end_date is not distinct from current_row.actual_end_date
    and new_is_paid is not distinct from current_row.is_paid;
end;
$$;
