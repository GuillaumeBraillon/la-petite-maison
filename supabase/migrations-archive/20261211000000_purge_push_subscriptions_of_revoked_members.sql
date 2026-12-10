-- ROADMAP SEC-06 (reste) : un membre dont l'accès est retiré garde ses abonnements push.
--
-- `send-push` ignore déjà les membres non autorisés, mais leurs abonnements restaient
-- en base. Désormais, ils sont supprimés dès que le membre :
--   - est désactivé (`is_allowed` passe de true à false) ;
--   - est supprimé ;
--   - est rattaché à un autre compte de connexion (`auth_user_id` change).
-- La fonction est SECURITY DEFINER : c'est l'admin qui modifie le membre, alors que la
-- policy de `push_subscriptions` ne laisse chacun voir que ses propres abonnements.

create or replace function public.purge_push_subscriptions_of_revoked_member()
returns trigger
  language plpgsql
  security definer
  set search_path to 'public'
as $$
begin
  if old.auth_user_id is null then
    return null;
  end if;

  if tg_op = 'DELETE'
     or (old.is_allowed and not new.is_allowed)
     or new.auth_user_id is distinct from old.auth_user_id then
    delete from public.push_subscriptions where user_id = old.auth_user_id;
  end if;

  return null;
end;
$$;

revoke execute on function public.purge_push_subscriptions_of_revoked_member() from public, anon, authenticated;

drop trigger if exists trg_members_purge_push_subscriptions on public.members;
create trigger trg_members_purge_push_subscriptions
  after update of is_allowed, auth_user_id or delete on public.members
  for each row execute function public.purge_push_subscriptions_of_revoked_member();

-- Nettoyage unique : abonnements des membres déjà désactivés.
-- Seuls les comptes rattachés à une fiche membre désactivée sont visés : un abonnement
-- dont le compte n'a pas de fiche liée par `auth_user_id` n'est pas touché.
delete from public.push_subscriptions ps
using public.members m
where m.auth_user_id = ps.user_id
  and not m.is_allowed;
