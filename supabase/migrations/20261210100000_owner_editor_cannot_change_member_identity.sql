-- ROADMAP SEC-04 : un validateur (owner éditeur) ne peut plus modifier l'identité
-- d'un membre : ni le compte de connexion lié (auth_user_id), ni l'email d'un
-- membre déjà autorisé. Sinon, il pourrait mettre sa propre adresse sur la fiche
-- d'un membre autorisé, se connecter avec et hériter de ses droits.
-- Les admins ne passent pas par cette garde (policy members_admin_update).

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

revoke all on function public.owner_editor_member_update_is_safe(uuid, text, boolean, text, uuid) from public, anon;
grant execute on function public.owner_editor_member_update_is_safe(uuid, text, boolean, text, uuid) to authenticated, service_role;

drop policy if exists "members_owner_editor_update_non_admin" on public.members;

create policy "members_owner_editor_update_non_admin" on public.members
  for update
  using (public.current_member_is_owner_editor() and role <> 'admin')
  with check (
    public.current_member_is_owner_editor()
    and public.owner_editor_member_update_is_safe(id, role, is_allowed, email, auth_user_id)
  );

-- L'ancienne signature (3 arguments) n'est plus utilisée par aucune policy.
drop function if exists public.owner_editor_member_update_is_safe(uuid, text, boolean);
