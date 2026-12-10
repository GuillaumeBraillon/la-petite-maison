-- Membres : inscription (SEC-03), lecture, droits des validateurs (SEC-04, D6) et de chacun sur sa fiche
-- (préférences seulement : nom, rôle, rattachement et autorisation restent aux validateurs / à l'admin).

-- ------------------------------------------------------------
-- Inscription (SEC-03)
-- ------------------------------------------------------------

begin;
select tests.login('inconnu@test.fr');
set local role authenticated;
select tests.check(
  tests.affected($$ insert into public.members (auth_user_id, email, first_name, last_name, label, role, is_allowed, is_editor)
    values ('00000000-0000-0000-0000-0000000000f1', 'inconnu@test.fr', 'Ines', 'Connue', 'Nouvelle', 'sub_member', false, false) $$) = 1,
  'inscription : demande d''accès avec son propre email');
rollback;

begin;
select tests.login('inconnu@test.fr');
set local role authenticated;
select tests.check(
  tests.denied($$ insert into public.members (auth_user_id, email, first_name, last_name, label, role, is_allowed, is_editor)
    values ('00000000-0000-0000-0000-0000000000f1', 'tante@famille.fr', 'Marie', 'Dupont', 'Tante', 'sub_member', false, false) $$),
  'inscription : impossible de se présenter avec l''email de quelqu''un d''autre (SEC-03)');
select tests.check(
  tests.denied($$ insert into public.members (auth_user_id, email, first_name, last_name, label, role, is_allowed, is_editor)
    values ('00000000-0000-0000-0000-0000000000f1', 'inconnu@test.fr', 'Ines', 'Connue', 'Nouvelle', 'admin', true, false) $$),
  'inscription : impossible de s''inscrire déjà autorisé ou admin');
rollback;

-- ------------------------------------------------------------
-- Lecture
-- ------------------------------------------------------------

begin;
select tests.login('attente@test.fr');
set local role authenticated;
select tests.check((select count(*) from public.members) = 1, 'membre en attente : ne voit que sa propre fiche');
rollback;

begin;
select tests.logout();
set local role anon;
select tests.check((select count(*) from public.members) = 0, 'visiteur : aucun membre visible');
rollback;

begin;
select tests.login('famille2@test.fr');
set local role authenticated;
select tests.check((select count(*) from public.members) = 7, 'membre autorisé : voit tous les membres (D5)');
rollback;

-- ------------------------------------------------------------
-- Validateur (SEC-04, D6)
-- ------------------------------------------------------------

begin;
select tests.login('validateur@test.fr');
set local role authenticated;
select tests.check(
  tests.affected($$ update public.members set label = 'Neveu préféré' where id = '10000000-0000-0000-0000-0000000000c1' $$) = 1,
  'validateur : modifie le libellé d''un membre');
select tests.check(
  tests.denied($$ update public.members set role = 'owner' where id = '10000000-0000-0000-0000-0000000000c1' $$),
  'validateur : impossible de changer le rôle d''un membre (D6)');
select tests.check(
  tests.denied($$ update public.members set is_editor = true where id = '10000000-0000-0000-0000-0000000000b1' $$),
  'validateur : impossible de nommer un validateur (D6)');
select tests.check(
  tests.denied($$ update public.members set email = 'pirate@test.fr' where id = '10000000-0000-0000-0000-0000000000c1' $$),
  'validateur : impossible de changer l''email d''un membre autorisé (SEC-04)');
select tests.check(
  tests.denied($$ update public.members set auth_user_id = '00000000-0000-0000-0000-0000000000e1' where id = '10000000-0000-0000-0000-0000000000c1' $$),
  'validateur : impossible de rattacher la fiche à un autre compte (SEC-04)');
select tests.check(
  tests.denied($$ update public.members set is_allowed = true where id = '10000000-0000-0000-0000-0000000000d1' $$),
  'validateur : impossible d''autoriser un membre (réservé à l''admin)');
select tests.check(
  tests.affected($$ update public.members set label = 'x' where id = '10000000-0000-0000-0000-00000000000a' $$) = 0,
  'validateur : aucune modification possible sur un admin');
select tests.check(
  tests.denied($$ insert into public.members (email, first_name, last_name, label, role, is_allowed, is_editor)
    values ('nouveau@test.fr', 'Noé', 'Nouveau', 'Ami', 'owner', false, false) $$),
  'validateur : ne crée que des membres Famille & Amis (D6)');
rollback;

begin;
select tests.login('admin@test.fr');
set local role authenticated;
select tests.check(
  tests.affected($$ update public.members set is_allowed = true, role = 'owner' where id = '10000000-0000-0000-0000-0000000000d1' $$) = 1,
  'admin : autorise un membre et choisit son rôle');
rollback;

-- ------------------------------------------------------------
-- Chacun sur sa fiche
-- ------------------------------------------------------------

begin;
select tests.login('famille@test.fr');
set local role authenticated;
select tests.check(
  tests.affected($$ update public.members set email_notifications_enabled = false where id = '10000000-0000-0000-0000-0000000000c1' $$) = 1,
  'membre : change sa préférence de notifications email');
select tests.check(
  tests.denied($$ update public.members set first_name = 'Samuel' where id = '10000000-0000-0000-0000-0000000000c1' $$),
  'membre : son nom et son libellé sont gérés par un validateur ou l''admin');
select tests.check(
  tests.denied($$ update public.members set role = 'admin' where id = '10000000-0000-0000-0000-0000000000c1' $$),
  'membre : impossible de se donner un autre rôle');
select tests.check(
  tests.affected($$ update public.members set first_name = 'x' where id = '10000000-0000-0000-0000-0000000000c2' $$) = 0,
  'membre : aucune modification sur la fiche d''un autre');
rollback;

begin;
select tests.login('attente@test.fr');
set local role authenticated;
select tests.check(
  tests.denied($$ update public.members set is_allowed = true where id = '10000000-0000-0000-0000-0000000000d1' $$),
  'membre en attente : impossible de s''autoriser lui-même');
rollback;

begin;
select tests.login('owner@test.fr');
set local role authenticated;
select tests.check(
  tests.affected($$ insert into public.members (email, first_name, last_name, label, role, is_allowed, is_editor, owner_id)
    values ('cousin@test.fr', 'Côme', 'Cousin', 'Cousin', 'sub_member', false, false, '10000000-0000-0000-0000-0000000000b1') $$) = 1,
  'propriétaire : ajoute un membre Famille & Amis rattaché à lui');
select tests.check(
  tests.denied($$ insert into public.members (email, first_name, last_name, label, role, is_allowed, is_editor, owner_id)
    values ('cousin2@test.fr', 'Côme', 'Cousin', 'Cousin', 'sub_member', false, false, '10000000-0000-0000-0000-0000000000b2') $$),
  'propriétaire : impossible d''ajouter un membre chez un autre propriétaire');
rollback;
