// Événement d'agenda d'une location : code partagé avec les Edge Functions (ROADMAP NOTIF-01).
// Seul le lien .ics public dépend de l'environnement : l'application y ajoute `VITE_SUPABASE_URL`.
import {
  buildRentalIcsPublicUrl as buildSharedRentalIcsPublicUrl,
  type BuildRentalCalendarEventInput,
} from "../../supabase/functions/_shared/calendarEvent.ts";

export {
  buildGoogleCalendarLink,
  buildIcsContent,
  buildRentalCalendarEvent,
  buildRentalGoogleCalendarLink,
  buildRentalIcsDataUrl,
  buildRentalIcsFilename,
  escapeIcsParam,
  escapeIcsText,
  isValidIcsEmail,
  type BuildRentalCalendarEventInput,
  type CalendarAttendee,
  type CalendarEventPayload,
} from "../../supabase/functions/_shared/calendarEvent.ts";

export const buildRentalIcsPublicUrl = (input: BuildRentalCalendarEventInput): string | null =>
  buildSharedRentalIcsPublicUrl({ supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string | undefined, ...input });
