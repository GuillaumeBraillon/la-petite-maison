-- ROADMAP SEC-09 : durcissements secondaires.
--
-- 1. Fonctions de garde SECURITY DEFINER appelables directement par l'API (RPC).
--    Elles lisent une ligne sans contrôler l'appelant : en les appelant avec des
--    valeurs devinées, on pouvait vérifier le contenu d'une location ou d'un membre
--    sans avoir le droit de le lire. Elles renvoient désormais `false` si l'appelant
--    n'a pas lui-même le droit d'utiliser la policy qui s'en sert (ce que les
--    policies vérifiaient déjà : aucun changement de comportement pour l'app), et
--    les visiteurs non connectés (`anon`) ne peuvent plus les exécuter.
--    Les autres fonctions `current_member_*` restent exécutables par `anon` : les
--    policies (déclarées `to public`) les appellent aussi pour un visiteur non
--    connecté, et elles ne renvoient rien sans session.
--
-- 2. Bucket `public-page-images` : 5 Mo maximum et images uniquement (mêmes règles
--    que le contrôle déjà fait dans l'app, `PublicPageImageGrid`).

-- 1a. Garde des modifications restreintes de location (owner non validateur, sub_member)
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
  language plpgsql
  stable
  security definer
  set search_path to 'public'
as $$
declare
  current_row public.rentals;
  expected_price numeric;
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

-- 1b. Garde des modifications de membre par un validateur (owner éditeur)
create or replace function public.owner_editor_member_update_is_safe(
  target_id uuid,
  new_role text,
  new_is_allowed boolean,
  new_email text,
  new_auth_user_id uuid
) returns boolean
  language plpgsql
  stable
  security definer
  set search_path to 'public'
as $$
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

  return new_role <> 'admin'
    and new_is_allowed is not distinct from current_row.is_allowed;
end;
$$;

-- 1c. Plus d'exécution par les visiteurs non connectés
revoke execute on function public.restricted_rental_update_is_safe(
  uuid, timestamp with time zone, timestamp with time zone, integer, uuid, uuid, numeric, text, numeric, numeric,
  timestamp with time zone, timestamp with time zone, boolean
) from public, anon;

revoke execute on function public.member_self_metadata_update_is_safe(
  uuid, uuid, text, boolean, text, text, text, text, uuid, boolean, text
) from public, anon;

revoke execute on function public.owner_editor_member_update_is_safe(uuid, text, boolean, text, uuid) from public, anon;

-- 2. Bucket des photos de la page publique : 5 Mo maximum, images uniquement
update storage.buckets
set
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']
where id = 'public-page-images';
