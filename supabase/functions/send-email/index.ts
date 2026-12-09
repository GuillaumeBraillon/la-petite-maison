/**
 * send-email — Supabase Edge Function (Deno runtime)
 *
 * Envoie des emails transactionnels via l'API Brevo (v3).
 *
 * Flux :
 *  1. Reçoit une liste d'emails de membres + le contenu HTML/texte de l'email
 *  2. Filtre côté serveur les membres ayant `email_notifications_enabled = true`
 *  3. Envoie un seul appel Brevo regroupant tous les destinataires
 *  4. Retourne le nombre d'emails envoyés
 *
 * Variables d'environnement requises :
 *  - SUPABASE_URL
 *  - SUPABASE_SERVICE_ROLE_KEY
 *  - BREVO_API_KEY
 *  - EMAIL_SENDER_ADDRESS (optionnel, défaut no-reply@...)
 *  - EMAIL_SENDER_NAME (optionnel, défaut "La Petite Maison")
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

interface EmailRecipient {
  email: string;
  name?: string;
}

interface SendEmailRequest {
  /** Emails des membres concernés — filtrés par email_notifications_enabled côté EF */
  memberEmails: string[];
  /** Emails envoyés directement, sans filtre email_notifications_enabled (ex: email de bienvenue) */
  directEmails?: string[];
  subject: string;
  htmlContent: string;
  textContent?: string;
}

interface BrevoEmailPayload {
  sender: { name: string; email: string };
  to: EmailRecipient[];
  subject: string;
  htmlContent: string;
  textContent?: string;
}

interface DbMemberRow {
  email: string;
  first_name: string;
  last_name: string;
}

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const BREVO_API_KEY = Deno.env.get("BREVO_API_KEY") ?? "";
const EMAIL_SENDER_ADDRESS = Deno.env.get("EMAIL_SENDER_ADDRESS") ?? "no-reply@lapetitemaison.guillaumebraillon.fr";
const EMAIL_SENDER_NAME = Deno.env.get("EMAIL_SENDER_NAME") ?? "La Petite Maison";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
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

/**
 * Filtre les emails passés pour ne garder que ceux des membres
 * ayant `email_notifications_enabled = true` et `is_allowed = true`.
 */
const filterEnabledRecipients = async (memberEmails: string[]): Promise<EmailRecipient[]> => {
  if (memberEmails.length === 0) return [];

  const normalizedEmails = [...new Set(memberEmails.map((e) => e.trim().toLowerCase()).filter(Boolean))];

  const { data, error } = await supabase
    .from("members")
    .select("email, first_name, last_name")
    .in("email", normalizedEmails)
    .eq("email_notifications_enabled", true)
    .eq("is_allowed", true)
    .not("email", "is", null);

  if (error) {
    logError("filter_recipients_failed", error, { emails: normalizedEmails });
    return [];
  }

  const rows = (data ?? []) as DbMemberRow[];

  return rows.map((row) => ({
    email: row.email.trim().toLowerCase(),
    name: `${row.first_name} ${row.last_name}`.trim() || undefined,
  }));
};

/**
 * Envoie un email via l'API Brevo (v3).
 * Lève une erreur si la réponse HTTP n'est pas 2xx.
 */
const sendBrevoEmail = async (payload: BrevoEmailPayload): Promise<void> => {
  if (!BREVO_API_KEY) {
    throw new Error("BREVO_API_KEY est manquante — email non envoyé.");
  }

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-key": BREVO_API_KEY,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Brevo API error ${response.status}: ${body}`);
  }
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

  // Vérification du token Bearer (caller authentifié)
  const authHeader = request.headers.get("authorization") ?? request.headers.get("Authorization") ?? "";
  const parts = authHeader.split(" ");
  const scheme = parts[0] ?? "";
  const token = parts[1] ?? "";

  if (scheme.toLowerCase() !== "bearer" || !token.trim()) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let body: SendEmailRequest;
  try {
    body = (await request.json()) as SendEmailRequest;
  } catch (err) {
    return new Response(JSON.stringify({ error: "Invalid JSON", detail: toErrorMessage(err) }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const { memberEmails = [], directEmails = [], subject, htmlContent, textContent } = body;

  if (!subject || !htmlContent) {
    return new Response(JSON.stringify({ error: "subject et htmlContent sont requis." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  logInfo("received", { recipientCount: memberEmails.length, directCount: directEmails.length, subject });

  const filteredRecipients = await filterEnabledRecipients(memberEmails);

  // Destinataires directs (bypass filtre) : résolution du nom si possible, sinon email seul
  const filteredEmails = new Set(filteredRecipients.map((r) => r.email));
  const normalizedDirectEmails = [...new Set((directEmails as string[]).map((e) => e.trim().toLowerCase()).filter(Boolean))];

  let directRecipients: EmailRecipient[] = [];
  if (normalizedDirectEmails.length > 0) {
    const { data: directData } = await supabase
      .from("members")
      .select("email, first_name, last_name")
      .in("email", normalizedDirectEmails)
      .not("email", "is", null);
    const knownMap = new Map<string, DbMemberRow>();
    for (const row of (directData ?? []) as DbMemberRow[]) {
      knownMap.set(row.email.trim().toLowerCase(), row);
    }
    directRecipients = normalizedDirectEmails
      .filter((e) => !filteredEmails.has(e)) // évite les doublons
      .map((e) => {
        const row = knownMap.get(e);
        return row ? { email: e, name: `${row.first_name} ${row.last_name}`.trim() || undefined } : { email: e };
      });
  }

  const recipients: EmailRecipient[] = [...filteredRecipients, ...directRecipients];

  if (recipients.length === 0) {
    logInfo("no_recipients", { reason: "aucun destinataire avec email_notifications_enabled=true" });
    return new Response(JSON.stringify({ sent: 0, recipients: [] }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const payload: BrevoEmailPayload = {
    sender: { name: EMAIL_SENDER_NAME, email: EMAIL_SENDER_ADDRESS },
    to: recipients,
    subject,
    htmlContent,
    ...(textContent ? { textContent } : {}),
  };

  try {
    await sendBrevoEmail(payload);
    logInfo("completed", {
      sent: recipients.length,
      recipients: recipients.map((r) => r.email),
    });
    return new Response(JSON.stringify({ sent: recipients.length, recipients: recipients.map((r) => r.email) }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    logError("delivery_failed", err, { recipients: recipients.map((r) => r.email) });
    return new Response(JSON.stringify({ error: "Email delivery failed", detail: toErrorMessage(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
