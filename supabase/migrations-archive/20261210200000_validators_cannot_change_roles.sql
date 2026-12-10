-- ROADMAP SEC-04 / décision D6 (10/12/2026) : seul un admin choisit le rôle d'un
-- membre et le statut « Validateur ». Un validateur (owner éditeur) peut toujours
-- créer, modifier et supprimer des membres, mais :
--   - il ne crée que des membres « Famille & Amis » (sub_member), non validateurs ;
--   - il ne change ni le rôle ni le statut « Validateur » d'un membre existant.

-- 1. Garde de modification : nouvelle signature avec `new_is_editor`.
create or replace function public.owner_editor_member_update_is_safe(
  target_id uuid,
  new_role text,
  new_is_allowed boolean,
  new_email text,
  new_auth_user_id uuid,
  new_is_editor boolean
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

  -- Décision D6 : rôle et statut « Validateur » réservés aux admins.
  return new_role is not distinct from current_row.role
    and new_is_editor is not distinct from current_row.is_editor
    and new_is_allowed is not distinct from current_row.is_allowed;
end;
$$;

revoke execute on function public.owner_editor_member_update_is_safe(uuid, text, boolean, text, uuid, boolean) from public, anon;
grant execute on function public.owner_editor_member_update_is_safe(uuid, text, boolean, text, uuid, boolean) to authenticated, service_role;

drop policy if exists "members_owner_editor_update_non_admin" on public.members;
create policy "members_owner_editor_update_non_admin" on public.members
  for update
  using (public.current_member_is_owner_editor() and role <> 'admin')
  with check (
    public.current_member_is_owner_editor()
    and public.owner_editor_member_update_is_safe(id, role, is_allowed, email, auth_user_id, is_editor)
  );

-- L'ancienne signature n'est plus utilisée par aucune policy.
drop function if exists public.owner_editor_member_update_is_safe(uuid, text, boolean, text, uuid);

-- 2. Création : un validateur ne crée que des membres « Famille & Amis » non validateurs.
drop policy if exists "members_owner_editor_insert_non_admin" on public.members;
create policy "members_owner_editor_insert_non_admin" on public.members
  for insert
  with check (
    public.current_member_is_owner_editor()
    and role = 'sub_member'
    and is_editor = false
    and is_allowed = false
  );
