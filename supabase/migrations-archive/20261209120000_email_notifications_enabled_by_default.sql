-- ============================================================
-- Notifications par email activées par défaut (opt-out)
-- ============================================================
--
-- Contexte : application familiale, utilisée en grande partie par des
-- propriétaires retraités. Les emails doivent arriver sans action de leur part.
-- Chaque membre peut ensuite les désactiver depuis son profil.
--
-- Avant cette migration, la colonne valait `false` par défaut : un membre
-- nouvellement créé ne recevait aucun email de location tant qu'il n'avait pas
-- activé l'option lui-même.
--
-- Au 2026-12-09, les 9 membres autorisés avaient tous déjà activé les emails :
-- la mise à jour ci-dessous ne concerne que des membres en attente ou révoqués.
-- Elle ne revient sur aucun choix de désactivation d'un membre actif.

alter table public.members
  alter column email_notifications_enabled set default true;

update public.members
set email_notifications_enabled = true
where email_notifications_enabled = false;

comment on column public.members.email_notifications_enabled is
  'Préférence utilisateur : true = recevoir les notifications par email (Brevo). Activé par défaut (opt-out).';
