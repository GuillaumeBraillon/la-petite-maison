-- ROADMAP NOTIF-03 : nouvelle notification « suggestion publiée » (push + ligne in-app).
-- La fonction send-push enregistre chaque notification dans user_notifications :
-- le type doit être accepté par la contrainte, sinon l'enregistrement échoue.

alter table public.user_notifications drop constraint if exists user_notifications_type_check;

alter table public.user_notifications
  add constraint user_notifications_type_check check (
    type = any (array[
      'rental_created',
      'rental_confirmed',
      'rental_rejected',
      'rental_reminder',
      'rental_completed',
      'rental_deleted',
      'rental_paid',
      'request_pending',
      'app_updated',
      'suggestion_posted'
    ]::text[])
  );
