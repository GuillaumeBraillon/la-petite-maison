// supabase/functions/inactive-login-reminder/index.ts
//
// Relance par email les membres inactifs qui acceptent les emails (règles et texte :
// `_shared/inactiveReminder.ts`). Appelée chaque jour par `inactive-login-reminder.yml`,
// avec l'en-tête `x-cron-secret`.
//
// Le dépôt GitHub est public, donc les journaux du workflow aussi : la réponse ne contient
// jamais d'adresse, de nom ni de détail d'erreur, seulement des identifiants (AUDIT I6).
// Si au moins une relance échoue, la réponse est 502 et le workflow passe au rouge ; les
// membres déjà relancés ne le seront pas une seconde fois.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { buildReminderEmail, shouldRemind, type ReminderEmail } from "../_shared/inactiveReminder.ts";

interface ReminderRequest {
  inactiveDays?: number;
  reminderCooldownDays?: number;
  dryRun?: boolean;
  limit?: number;
}

interface MemberRow {
  id: string;
  email: string | null;
  first_name: string;
  auth_provider: string | null;
  created_at: string;
  last_login: string | null;
  last_inactive_reminder_at: string | null;
}

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const CRON_SECRET = Deno.env.get("INACTIVE_REMINDER_CRON_SECRET") ?? "";
const APP_URL = (Deno.env.get("APP_URL") ?? "https://lapetitemaison.guillaumebraillon.fr").replace(/\/$/, "");
const DEFAULT_INACTIVE_DAYS = Number.parseInt(Deno.env.get("INACTIVE_REMINDER_DAYS") ?? "30", 10);
const DEFAULT_REMINDER_COOLDOWN_DAYS = Number.parseInt(Deno.env.get("INACTIVE_REMINDER_COOLDOWN_DAYS") ?? "7", 10);
const DEFAULT_LIMIT = Number.parseInt(Deno.env.get("INACTIVE_REMINDER_LIMIT") ?? "300", 10);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error("SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont requis.");
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const toErrorMessage = (error: unknown): string => {
  // Les erreurs de la base sont de simples objets avec un `message`.
  if (typeof error === "object" && error !== null && "message" in error) return String(error.message);
  return String(error);
};

const logInfo = (event: string, meta?: Record<string, unknown>): void => {
  console.log(JSON.stringify({ level: "info", event, ...(meta ?? {}) }));
};

const logError = (event: string, error: unknown, meta?: Record<string, unknown>): void => {
  console.error(JSON.stringify({ level: "error", event, error: toErrorMessage(error), ...(meta ?? {}) }));
};

const isGoogleProvider = (provider: string | null): boolean => {
  if (!provider) return false;
  return provider.toLowerCase().includes("google");
};

/** Comparaison en temps constant pour ne pas révéler le secret par la durée de réponse. */
const secretsMatch = (provided: string, expected: string): boolean => {
  const encoder = new TextEncoder();
  const a = encoder.encode(provided);
  const b = encoder.encode(expected);
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i += 1) {
    diff |= (a[i] ?? 0) ^ b[i];
  }
  return diff === 0;
};

const buildResetLink = async (memberId: string, email: string): Promise<string | undefined> => {
  const { data, error } = await supabase.auth.admin.generateLink({
    type: "recovery",
    email,
    options: {
      redirectTo: APP_URL,
    },
  });

  if (error) {
    logError("generate_reset_link_failed", error, { memberId });
    return undefined;
  }

  const actionLink =
    (data as { properties?: { action_link?: string }; action_link?: string } | null)?.properties?.action_link ??
    (data as { properties?: { action_link?: string }; action_link?: string } | null)?.action_link;

  return actionLink && actionLink.length > 0 ? actionLink : undefined;
};

const dispatchReminderEmail = async (email: string, template: ReminderEmail): Promise<void> => {
  // En-tête explicite : send-email reconnaît l'appel interne à la clé service-role.
  // memberEmails (et non directEmails) : send-email revérifie le choix du membre.
  const { data, error } = await supabase.functions.invoke("send-email", {
    headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` },
    body: {
      memberEmails: [email],
      subject: template.subject,
      htmlContent: template.htmlContent,
      textContent: template.textContent,
    },
  });

  if (error) throw error;
  // send-email répond 200 avec `sent: 0` si aucun membre autorisé ne correspond à l'adresse.
  if ((data as { sent?: number } | null)?.sent !== 1) throw new Error("Email non envoyé : aucun destinataire retenu par send-email.");
};

const parseIntOrDefault = (value: unknown, fallback: number): number => {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return Math.floor(value);
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number.parseInt(value, 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return fallback;
};

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (!CRON_SECRET) {
    return new Response(JSON.stringify({ error: "INACTIVE_REMINDER_CRON_SECRET is not configured" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const providedSecret = request.headers.get("x-cron-secret") ?? "";
  if (!secretsMatch(providedSecret, CRON_SECRET)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let body: ReminderRequest = {};
  try {
    body = (await request.json()) as ReminderRequest;
  } catch {
    body = {};
  }

  const inactiveDays = parseIntOrDefault(body.inactiveDays, DEFAULT_INACTIVE_DAYS);
  const reminderCooldownDays = parseIntOrDefault(body.reminderCooldownDays, DEFAULT_REMINDER_COOLDOWN_DAYS);
  const limit = parseIntOrDefault(body.limit, DEFAULT_LIMIT);
  const dryRun = body.dryRun === true;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  logInfo("received", { inactiveDays, reminderCooldownDays, limit, dryRun });

  const { data, error } = await supabase
    .from("members")
    .select("id,email,first_name,auth_provider,created_at,last_login,last_inactive_reminder_at")
    .eq("is_allowed", true)
    .eq("email_notifications_enabled", true)
    .not("email", "is", null)
    .limit(limit);

  if (error) {
    logError("load_members_failed", error);
    return new Response(JSON.stringify({ error: "Failed to load members" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const members = ((data ?? []) as MemberRow[]).filter((member) => !!member.email);
  const candidates = members.filter((member) => shouldRemind(member, { nowMs, inactiveDays, cooldownDays: reminderCooldownDays }));

  if (dryRun) {
    return new Response(
      JSON.stringify({
        inactiveDays,
        reminderCooldownDays,
        scanned: members.length,
        candidates: candidates.map((member) => member.id),
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  let sent = 0;
  const failedMemberIds: string[] = [];

  for (const member of candidates) {
    const email = member.email?.trim().toLowerCase();
    if (!email) continue;

    try {
      const resetUrl = isGoogleProvider(member.auth_provider) ? undefined : await buildResetLink(member.id, email);
      const template = buildReminderEmail({ firstName: member.first_name, inactiveDays, loginUrl: APP_URL, resetUrl });

      await dispatchReminderEmail(email, template);
      sent += 1;

      const { error: updateError } = await supabase.from("members").update({ last_inactive_reminder_at: nowIso }).eq("id", member.id);

      // Sans cette date, le membre serait relancé dès demain : à signaler comme un échec.
      if (updateError) throw updateError;
    } catch (err: unknown) {
      failedMemberIds.push(member.id);
      logError("send_reminder_failed", err, { memberId: member.id });
    }
  }

  logInfo("completed", {
    scanned: members.length,
    candidates: candidates.length,
    sent,
    failed: failedMemberIds.length,
  });

  return new Response(
    JSON.stringify({
      inactiveDays,
      reminderCooldownDays,
      scanned: members.length,
      candidates: candidates.length,
      sent,
      failed: failedMemberIds.length,
      failedMemberIds,
    }),
    { status: failedMemberIds.length > 0 ? 502 : 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
});
