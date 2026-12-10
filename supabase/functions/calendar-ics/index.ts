interface CalendarIcsQuery {
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  location?: string;
  url?: string;
  attendees?: string;
  filename?: string;
}

declare const Deno: {
  serve: (handler: (request: Request) => Response | Promise<Response>) => void;
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

// Longueur maximale acceptée par champ : un lien de réservation reste bien en dessous.
const MAX_FIELD_LENGTH = 2000;
const MAX_ATTENDEES = 20;
const EMAIL_PATTERN = /^[^\s@,;:<>"\\]+@[^\s@,;:<>"\\]+\.[^\s@,;:<>"\\]+$/;

const truncate = (value: string): string => value.slice(0, MAX_FIELD_LENGTH);

// ROADMAP SEC-09 : les retours chariot (\r) et autres caractères de contrôle sont
// retirés pour qu'une valeur ne puisse pas ajouter de ligne au fichier .ics.
const escapeIcsText = (value: string): string =>
  truncate(value)
    .replace(/\r\n?/g, "\n")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");

/** Date ICS (UTC), ou `null` si la date reçue n'est pas valide. */
const toIcsDateTime = (isoDate: string): string | null => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return null;
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
};

/** Garde uniquement les liens http(s). */
const toSafeUrl = (value?: string): string | null => {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
};

const sanitizeFilename = (filename?: string): string => {
  if (!filename) return "reservation.ics";
  const safe = filename.slice(0, 120).replace(/[^a-zA-Z0-9._-]/g, "-");
  if (!safe.endsWith(".ics")) return `${safe}.ics`;
  return safe;
};

Deno.serve((request: Request): Response => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const { searchParams } = new URL(request.url);
  const query: CalendarIcsQuery = {
    title: searchParams.get("title") ?? "Réservation",
    description: searchParams.get("description") ?? "",
    startDate: searchParams.get("startDate") ?? "",
    endDate: searchParams.get("endDate") ?? "",
    location: searchParams.get("location") ?? undefined,
    url: searchParams.get("url") ?? undefined,
    attendees: searchParams.get("attendees") ?? undefined,
    filename: searchParams.get("filename") ?? undefined,
  };

  if (!query.startDate || !query.endDate) {
    return new Response(JSON.stringify({ error: "startDate et endDate sont requis" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const dtStamp = toIcsDateTime(new Date().toISOString());
  const dtStart = toIcsDateTime(query.startDate);
  const dtEnd = toIcsDateTime(query.endDate);
  if (!dtStart || !dtEnd) {
    return new Response(JSON.stringify({ error: "startDate ou endDate invalide" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const uid = `ics-${crypto.randomUUID()}@lapetitemaison`;
  const safeUrl = toSafeUrl(query.url);

  // Seules les adresses email valides sont gardées : une valeur contenant un
  // retour à la ligne ou un « : » pourrait sinon ajouter des lignes au fichier.
  const attendees = (query.attendees ?? "")
    .split(",")
    .map((email) => email.trim())
    .filter((email) => email.length > 0 && email.length <= 254 && EMAIL_PATTERN.test(email))
    .slice(0, MAX_ATTENDEES)
    .map((email) => `ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:MAILTO:${email}`);

  const icsContent = [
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
    `SUMMARY:${escapeIcsText(query.title)}`,
    `DESCRIPTION:${escapeIcsText(query.description)}`,
    ...(query.location ? [`LOCATION:${escapeIcsText(query.location)}`] : []),
    ...attendees,
    ...(safeUrl ? [`URL:${escapeIcsText(safeUrl)}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  return new Response(icsContent, {
    status: 200,
    headers: {
      ...corsHeaders,
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${sanitizeFilename(query.filename)}"`,
      "Cache-Control": "public, max-age=300",
    },
  });
});
