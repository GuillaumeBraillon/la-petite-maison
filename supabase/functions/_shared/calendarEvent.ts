/**
 * calendarEvent.ts — Événement d'agenda d'une location (lien Google Agenda, fichier .ics).
 *
 * Code pur, sans dépendance hors de `_shared` : il sert à l'application (réexporté par
 * `src/services/calendarEvent.ts`) et aux Edge Functions (Deno), pour que les liens d'agenda
 * des emails soient les mêmes côté serveur (ROADMAP NOTIF-01).
 */

import { toParisDateString } from "./notificationFormat.ts";
import type { NotificationRental, NotificationRentalStatus } from "./rentalPushMessages.ts";

/** Libellés des statuts : source de `RENTAL_STATUS_LABEL_MAP` (`src/services/rentalStatus.ts`). */
export const RENTAL_STATUS_LABELS: Record<NotificationRentalStatus, string> = {
  pending: "En attente",
  confirmed: "Confirmé",
  completed: "Terminé",
  rejected: "Rejeté",
};

type CalendarMember = { firstName: string; lastName: string; email?: string };

const DEFAULT_APP_URL = "https://lapetitemaison.guillaumebraillon.fr";
const HOUSE_ADDRESS = "235 Rte Patrick Zedda, 83500 La Seyne-sur-Mer";

export interface CalendarAttendee {
  email: string;
  name?: string;
}

export interface CalendarEventPayload {
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  location?: string;
  attendees?: CalendarAttendee[];
  url?: string;
  uid?: string;
}

export interface BuildRentalCalendarEventInput {
  rental: NotificationRental;
  owner?: CalendarMember;
  subMember?: {
    label?: string;
    firstName?: string;
    lastName?: string;
  };
  appUrl?: string;
  functionsBaseUrl?: string;
  /** URL du projet Supabase, d'où se déduit l'adresse des fonctions (`VITE_SUPABASE_URL` côté application). */
  supabaseUrl?: string;
}

const slugifyForFilename = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();

const getFunctionsBaseUrl = (override?: string, supabaseUrl?: string): string | null => {
  if (override) return override;
  if (!supabaseUrl) return null;
  try {
    const parsed = new URL(supabaseUrl);
    const host = parsed.hostname;
    const projectRef = host.split(".")[0];
    if (!projectRef) return null;
    return `https://${projectRef}.functions.supabase.co`;
  } catch {
    return null;
  }
};

const toGoogleDateTime = (isoDate: string): string =>
  new Date(isoDate)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");

const toIcsDateTime = (isoDate: string): string =>
  new Date(isoDate)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");

// Caractères de contrôle, sauf le saut de ligne (\n) qui est échappé à part.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0009\u000b-\u001f\u007f]/g;
const ICS_EMAIL_PATTERN = /^[^\s@,;:<>"\\]+@[^\s@,;:<>"\\]+\.[^\s@,;:<>"\\]+$/;

/**
 * Échappe un texte pour une valeur ICS (RFC 5545). Les retours chariot et les
 * caractères de contrôle sont retirés : une note saisie ne peut pas ajouter de
 * ligne au fichier (ROADMAP SEC-09).
 */
export const escapeIcsText = (value: string): string =>
  value.replace(/\r\n?/g, "\n").replace(CONTROL_CHARS, "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");

/** Valeur de paramètre ICS (ex. `CN`) : entre guillemets, sans guillemets ni sauts de ligne. */
export const escapeIcsParam = (value: string): string => `"${value.replace(/[\r\n"]/g, " ").replace(CONTROL_CHARS, "")}"`;

export const isValidIcsEmail = (email: string): boolean => email.length <= 254 && ICS_EMAIL_PATTERN.test(email);

const buildDisplayName = (
  owner?: CalendarMember,
  subMember?: {
    label?: string;
    firstName?: string;
    lastName?: string;
  }
): string => {
  if (subMember?.label) return subMember.label;
  if (subMember?.firstName && subMember?.lastName) return `${subMember.firstName} ${subMember.lastName}`;
  if (owner) return `${owner.firstName} ${owner.lastName}`;
  return "Location";
};

export const buildRentalCalendarEvent = ({ rental, owner, subMember, appUrl = DEFAULT_APP_URL }: BuildRentalCalendarEventInput): CalendarEventPayload => {
  const displayName = buildDisplayName(owner, subMember);
  const ownerLabel = owner ? `${owner.firstName} ${owner.lastName}` : "";
  const statusLabel = RENTAL_STATUS_LABELS[rental.status];
  const rentalUrl = `${appUrl}?view=rentals&status=${rental.status}`;
  const title = `La Petite Maison - ${displayName}`;
  const details: string[] = [
    `Réservation : ${displayName}`,
    ...(ownerLabel && displayName !== ownerLabel ? [`Propriétaire : ${ownerLabel}`] : []),
    `Personnes : ${rental.guestCount}`,
    `Statut : ${statusLabel}`,
    `Tarif location : ${rental.price.toFixed(2)} €`,
    `Voir dans l'application : ${rentalUrl}`,
  ];

  if (rental.notes) {
    details.push(`Notes : ${rental.notes}`);
  }

  const attendees: CalendarAttendee[] = [];
  if (subMember && owner?.email) {
    attendees.push({
      email: owner.email,
      name: ownerLabel || undefined,
    });
  }

  return {
    title,
    description: details.join("\n"),
    startDate: rental.startDate,
    endDate: rental.endDate,
    location: HOUSE_ADDRESS,
    attendees,
    url: rentalUrl,
    uid: `rental-${rental.id}@lapetitemaison`,
  };
};

export const buildGoogleCalendarLink = (event: CalendarEventPayload): string => {
  const baseUrl = "https://calendar.google.com/calendar/render?action=TEMPLATE";
  const params = new URLSearchParams({
    text: event.title,
    details: event.description,
    dates: `${toGoogleDateTime(event.startDate)}/${toGoogleDateTime(event.endDate)}`,
  });

  if (event.location) {
    params.set("location", event.location);
  }

  if (event.attendees && event.attendees.length > 0) {
    params.set("add", event.attendees.map((attendee) => attendee.email).join(","));
  }

  return `${baseUrl}&${params.toString()}`;
};

export const buildIcsContent = (event: CalendarEventPayload): string => {
  const uid = event.uid ?? `${Date.now()}@lapetitemaison`;
  const dtStamp = toIcsDateTime(new Date().toISOString());
  const dtStart = toIcsDateTime(event.startDate);
  const dtEnd = toIcsDateTime(event.endDate);

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//La Petite Maison//Reservations//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${escapeIcsText(uid)}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    `DESCRIPTION:${escapeIcsText(event.description)}`,
    ...(event.location ? [`LOCATION:${escapeIcsText(event.location)}`] : []),
    ...(event.attendees && event.attendees.length > 0
      ? event.attendees
          .filter((attendee) => isValidIcsEmail(attendee.email))
          .map((attendee) => {
            const attendeeEmail = `MAILTO:${attendee.email}`;
            const common = "CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE";
            if (attendee.name) {
              return `ATTENDEE;${common};CN=${escapeIcsParam(attendee.name)}:${attendeeEmail}`;
            }
            return `ATTENDEE;${common}:${attendeeEmail}`;
          })
      : []),
    ...(event.url ? [`URL:${escapeIcsText(event.url)}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
};

export const buildRentalGoogleCalendarLink = (input: BuildRentalCalendarEventInput): string => buildGoogleCalendarLink(buildRentalCalendarEvent(input));

export const buildRentalIcsFilename = (input: BuildRentalCalendarEventInput): string => {
  const event = buildRentalCalendarEvent(input);
  const start = toParisDateString(event.startDate) ?? "date";
  const title = slugifyForFilename(event.title) || "reservation";
  return `${title}-${start}.ics`;
};

export const buildRentalIcsDataUrl = (input: BuildRentalCalendarEventInput): string => {
  const event = buildRentalCalendarEvent(input);
  const icsContent = buildIcsContent(event);
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(icsContent)}`;
};

export const buildRentalIcsPublicUrl = (input: BuildRentalCalendarEventInput): string | null => {
  const baseUrl = getFunctionsBaseUrl(input.functionsBaseUrl, input.supabaseUrl);
  if (!baseUrl) return null;

  const event = buildRentalCalendarEvent(input);
  const params = new URLSearchParams({
    title: event.title,
    description: event.description,
    startDate: event.startDate,
    endDate: event.endDate,
    filename: buildRentalIcsFilename(input),
  });

  if (event.location) {
    params.set("location", event.location);
  }
  if (event.url) {
    params.set("url", event.url);
  }
  if (event.attendees && event.attendees.length > 0) {
    params.set(
      "attendees",
      event.attendees
        .map((attendee) => attendee.email)
        .filter(isValidIcsEmail)
        .join(",")
    );
  }

  return `${baseUrl}/calendar-ics?${params.toString()}`;
};
