import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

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
  last_name: string;
  auth_provider: string | null;
  is_allowed: boolean;
  created_at: string;
  last_login: string | null;
  last_inactive_reminder_at: string | null;
}

interface EmailTemplate {
  subject: string;
  htmlContent: string;
  textContent: string;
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
  if (error instanceof Error) return error.message;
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

const toMs = (value: string | null | undefined): number | null => {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
};

const isInactiveEnough = (member: MemberRow, nowMs: number, inactiveDays: number): boolean => {
  const baseMs = toMs(member.last_login) ?? toMs(member.created_at);
  if (baseMs === null) return false;
  return nowMs - baseMs >= inactiveDays * 24 * 60 * 60 * 1000;
};

const isOutsideCooldown = (member: MemberRow, nowMs: number, cooldownDays: number): boolean => {
  const lastReminderMs = toMs(member.last_inactive_reminder_at);
  if (lastReminderMs === null) return true;
  return nowMs - lastReminderMs >= cooldownDays * 24 * 60 * 60 * 1000;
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

/** Le prénom vient du membre (ou de son compte Google) : il est échappé avant d'entrer dans le HTML (SEC-09). */
const escapeHtml = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const buildReminderTemplate = (params: { firstName: string; inactiveDays: number; loginUrl: string; resetUrl?: string; isGoogle: boolean }): EmailTemplate => {
  const { firstName, inactiveDays, loginUrl, resetUrl, isGoogle } = params;
  const subject = "On ne vous voit plus sur La Petite Maison";
  const greeting = firstName.trim() || "Bonjour";
  const resetBlock =
    !isGoogle && resetUrl
      ? `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#374151;">Si vous avez oublie votre mot de passe, vous pouvez en definir un nouveau :</p>
         <p style="margin:0 0 20px;">
           <a href="${resetUrl}" style="display:inline-block;padding:10px 20px;background-color:#ffffff;border:1px solid #d1d5db;color:#2563eb;font-size:14px;font-weight:600;border-radius:8px;text-decoration:none;">Reinitialiser mon mot de passe</a>
         </p>`
      : "";

  const htmlContent = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#f3f4f6;font-family:sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f3f4f6;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,0.08);">
          <tr>
            <td style="background-color:#2563eb;padding:20px 28px;">
              <p style="margin:0;font-size:18px;font-weight:700;color:#ffffff;">La Petite Maison</p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 16px;font-size:20px;font-weight:700;color:#111827;">${escapeHtml(greeting)}, nous avons besoin de vous</h1>
              <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#374151;">Vous ne vous etes pas connecte depuis environ ${inactiveDays} jours.</p>
              <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#374151;">Revenez consulter vos demandes et vos locations en un clic :</p>
              <p style="margin:0 0 20px;">
                <a href="${loginUrl}" style="display:inline-block;padding:10px 20px;background-color:#2563eb;color:#ffffff;font-size:14px;font-weight:600;border-radius:8px;text-decoration:none;">Se connecter a l'application</a>
              </p>
              ${resetBlock}
              <p style="margin:0;font-size:12px;line-height:1.6;color:#6b7280;">Si ce message ne vous concerne pas, vous pouvez simplement l'ignorer.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines = [`${greeting},`, "", `Vous ne vous etes pas connecte depuis environ ${inactiveDays} jours.`, "", `Se connecter : ${loginUrl}`];

  if (!isGoogle && resetUrl) {
    textLines.push(`Reinitialiser le mot de passe : ${resetUrl}`);
  }

  textLines.push("", "Si ce message ne vous concerne pas, ignorez-le.");

  return {
    subject,
    htmlContent,
    textContent: textLines.join("\n"),
  };
};

const buildResetLink = async (email: string): Promise<string | undefined> => {
  const { data, error } = await supabase.auth.admin.generateLink({
    type: "recovery",
    email,
    options: {
      redirectTo: APP_URL,
    },
  });

  if (error) {
    logError("generate_reset_link_failed", error, { email });
    return undefined;
  }

  const actionLink =
    (data as { properties?: { action_link?: string }; action_link?: string } | null)?.properties?.action_link ??
    (data as { properties?: { action_link?: string }; action_link?: string } | null)?.action_link;

  return actionLink && actionLink.length > 0 ? actionLink : undefined;
};

const dispatchReminderEmail = async (email: string, template: EmailTemplate): Promise<void> => {
  // En-tête explicite : send-email reconnaît l'appel interne à la clé service-role.
  const { error } = await supabase.functions.invoke("send-email", {
    headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` },
    body: {
      memberEmails: [],
      directEmails: [email],
      subject: template.subject,
      htmlContent: template.htmlContent,
      textContent: template.textContent,
    },
  });

  if (error) throw error;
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
    .select("id,email,first_name,last_name,auth_provider,is_allowed,created_at,last_login,last_inactive_reminder_at")
    .eq("is_allowed", true)
    .not("email", "is", null)
    .limit(limit);

  if (error) {
    logError("load_members_failed", error);
    return new Response(JSON.stringify({ error: "Failed to load members", detail: toErrorMessage(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const members = ((data ?? []) as MemberRow[]).filter((member) => !!member.email);
  const candidates = members.filter((member) => isInactiveEnough(member, nowMs, inactiveDays) && isOutsideCooldown(member, nowMs, reminderCooldownDays));

  if (dryRun) {
    return new Response(
      JSON.stringify({
        inactiveDays,
        reminderCooldownDays,
        scanned: members.length,
        candidates: candidates.map((member) => ({
          id: member.id,
          email: member.email,
          auth_provider: member.auth_provider,
          last_login: member.last_login,
          last_inactive_reminder_at: member.last_inactive_reminder_at,
        })),
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  let sent = 0;
  const failures: Array<{ memberId: string; email: string; reason: string }> = [];

  for (const member of candidates) {
    const email = member.email?.trim().toLowerCase();
    if (!email) continue;

    try {
      const googleProvider = isGoogleProvider(member.auth_provider);
      const resetUrl = googleProvider ? undefined : await buildResetLink(email);
      const template = buildReminderTemplate({
        firstName: member.first_name,
        inactiveDays,
        loginUrl: APP_URL,
        resetUrl,
        isGoogle: googleProvider,
      });

      await dispatchReminderEmail(email, template);

      const { error: updateError } = await supabase.from("members").update({ last_inactive_reminder_at: nowIso }).eq("id", member.id);

      if (updateError) {
        logError("mark_reminder_sent_failed", updateError, { memberId: member.id, email });
      }

      sent += 1;
    } catch (err: unknown) {
      failures.push({ memberId: member.id, email, reason: toErrorMessage(err) });
      logError("send_reminder_failed", err, { memberId: member.id, email });
    }
  }

  logInfo("completed", {
    scanned: members.length,
    candidates: candidates.length,
    sent,
    failed: failures.length,
  });

  return new Response(
    JSON.stringify({
      inactiveDays,
      reminderCooldownDays,
      scanned: members.length,
      candidates: candidates.length,
      sent,
      failed: failures.length,
      failures,
    }),
    { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
});
