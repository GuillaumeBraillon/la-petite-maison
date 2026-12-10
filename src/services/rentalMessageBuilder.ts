// Messages push de statut et de clôture : code partagé avec les Edge Functions (ROADMAP NOTIF-01).
export {
  buildCompletedBody,
  buildStatusMessage,
  getStatusNotificationTitle,
  getStatusNotificationType,
  isBroadcastStatus,
  type StatusMessage,
} from "../../supabase/functions/_shared/rentalPushMessages.ts";
