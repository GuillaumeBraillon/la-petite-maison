-- ROADMAP SEC-03 : la ligne « en attente » qu'un utilisateur crée lui-même à sa
-- première connexion doit porter SON identifiant ET SON email de session.
-- Avant : l'un OU l'autre suffisait (is_current_user_member_row), donc un compte
-- pouvait créer une demande avec l'email de quelqu'un d'autre.

drop policy if exists "members_insert_own_bootstrap_row" on public.members;

create policy "members_insert_own_bootstrap_row" on public.members
  for insert
  with check (
    auth.role() = 'authenticated'
    and auth_user_id = auth.uid()
    and public.current_auth_email() is not null
    and lower(email) = public.current_auth_email()
    and is_allowed = false
    and role = 'sub_member'
    and is_editor = false
    and owner_id is null
  );
