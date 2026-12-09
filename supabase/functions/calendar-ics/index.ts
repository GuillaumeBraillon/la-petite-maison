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

const escapeIcsText = (value: string): string => value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");

const toIcsDateTime = (isoDate: string): string =>
  new Date(isoDate)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");

const sanitizeFilename = (filename?: string): string => {
  if (!filename) return "reservation.ics";
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, "-");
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
  const uid = `ics-${crypto.randomUUID()}@lapetitemaison`;

  const attendees = (query.attendees ?? "")
    .split(",")
    .map((email) => email.trim())
    .filter((email) => email.length > 0)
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
    ...(query.url ? [`URL:${escapeIcsText(query.url)}`] : []),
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
