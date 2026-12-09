/**
 * send-email — Supabase Edge Function (Deno runtime)
 *
 * Envoie des emails transactionnels via l'API Brevo (v3).
 *
 * Sécurité (ROADMAP SEC-01) :
 *  - L'appelant DOIT être authentifié : soit un membre autorisé (JWT de session valide
 *    et `members.is_allowed = true`), soit un appel interne avec la clé service-role
 *    (ex. Edge Function `inactive-login-reminder`). La clé anon seule est refusée.
 *  - Les destinataires sont TOUJOURS des membres autorisés de la base : aucune adresse
 *    arbitraire n'est acceptée.
 *  - `directEmails` (envoi sans tenir compte de la préférence email du membre, ex. email
 *    de bienvenue ou relance) est réservé aux admins et aux appels service-role.
 *  - Un email distinct est envoyé à chaque destinataire : personne ne voit l'adresse
 *    des autres.
 *  - La réponse ne renvoie que des compteurs, jamais la liste des adresses.
 *
 * Flux :
 *  1. Authentifie l'appelant et valide la requête (types, tailles, nombre de destinataires)
 *  2. `memberEmails` : garde les membres autorisés ayant `email_notifications_enabled = true`
 *  3. `directEmails` : garde les membres autorisés (préférence ignorée)
 *  4. Envoie un email Brevo par destinataire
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
  /** Emails de membres envoyés sans filtre email_notifications_enabled (admin / service-role uniquement) */
  directEmails: string[];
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

type CallerContext = { kind: "service" } | { kind: "member"; userId: string; role: string };

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const BREVO_API_KEY = Deno.env.get("BREVO_API_KEY") ?? "";
const EMAIL_SENDER_ADDRESS = Deno.env.get("EMAIL_SENDER_ADDRESS") ?? "no-reply@lapetitemaison.guillaumebraillon.fr";
const EMAIL_SENDER_NAME = Deno.env.get("EMAIL_SENDER_NAME") ?? "La Petite Maison";

/** Garde-fous contre l'abus d'un compte membre compromis. */
const MAX_RECIPIENTS = 50;
const MAX_SUBJECT_LENGTH = 200;
const MAX_HTML_LENGTH = 100_000;
const MAX_TEXT_LENGTH = 50_000;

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

const jsonResponse = (status: number, body: Record<string, unknown>): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const extractBearerToken = (request: Request): string | null => {
  const authHeader = request.headers.get("authorization") ?? "";
  const [scheme, token] = authHeader.split(" ");
  if (!scheme || scheme.toLowerCase() !== "bearer" || !token?.trim()) return null;
  return token.trim();
};

/**
 * Identifie l'appelant. Refuse tout ce qui n'est ni la clé service-role,
 * ni la session d'un membre autorisé.
 */
const getCallerContext = async (request: Request): Promise<CallerContext> => {
  const token = extractBearerToken(request);
  if (!token) throw new HttpError(401, "Authorization Bearer requis.");

  if (token === SUPABASE_SERVICE_ROLE_KEY) {
    return { kind: "service" };
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser(token);
  if (userError || !user) throw new HttpError(401, "Session invalide.");

  const { data, error } = await supabase.from("members").select("role, is_allowed").eq("auth_user_id", user.id).maybeSingle();
  if (error) throw error;
  if (!data || data.is_allowed !== true) throw new HttpError(403, "Membre non autorisé.");

  return { kind: "member", userId: user.id, role: String(data.role) };
};

const isStringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === "string");

const normalizeEmails = (emails: string[]): string[] => [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))];

/** Valide la forme de la requête. Lève une HttpError 400 si elle est invalide. */
const parseRequest = (raw: unknown): SendEmailRequest => {
  if (typeof raw !== "object" || raw === null) throw new HttpError(400, "Corps JSON invalide.");
  const body = raw as Record<string, unknown>;

  const memberEmails = body.memberEmails ?? [];
  const directEmails = body.directEmails ?? [];
  if (!isStringArray(memberEmails) || !isStringArray(directEmails)) {
    throw new HttpError(400, "memberEmails et directEmails doivent être des listes d'emails.");
  }

  const { subject, htmlContent, textContent } = body;
  if (typeof subject !== "string" || !subject.trim() || subject.length > MAX_SUBJECT_LENGTH || /[\r\n]/.test(subject)) {
    throw new HttpError(400, "subject invalide.");
  }
  if (typeof htmlContent !== "string" || !htmlContent.trim() || htmlContent.length > MAX_HTML_LENGTH) {
    throw new HttpError(400, "htmlContent invalide.");
  }
  if (textContent !== undefined && (typeof textContent !== "string" || textContent.length > MAX_TEXT_LENGTH)) {
    throw new HttpError(400, "textContent invalide.");
  }

  const normalizedMembers = normalizeEmails(memberEmails);
  const normalizedDirect = normalizeEmails(directEmails);
  if (normalizedMembers.length + normalizedDirect.length > MAX_RECIPIENTS) {
    throw new HttpError(400, `Trop de destinataires (maximum ${MAX_RECIPIENTS}).`);
  }

  return {
    memberEmails: normalizedMembers,
    directEmails: normalizedDirect,
    subject: subject.trim(),
    htmlContent,
    ...(textContent ? { textContent } : {}),
  };
};

/**
 * Résout des emails en membres autorisés.
 * `requireNotificationsEnabled` : ne garde que ceux qui acceptent les emails.
 */
const resolveMemberRecipients = async (emails: string[], requireNotificationsEnabled: boolean): Promise<EmailRecipient[]> => {
  if (emails.length === 0) return [];

  let query = supabase.from("members").select("email, first_name, last_name").in("email", emails).eq("is_allowed", true).not("email", "is", null);
  if (requireNotificationsEnabled) {
    query = query.eq("email_notifications_enabled", true);
  }

  const { data, error } = await query;
  if (error) throw error;

  return ((data ?? []) as DbMemberRow[]).map((row) => ({
    email: row.email.trim().toLowerCase(),
    name: `${row.first_name} ${row.last_name}`.trim() || undefined,
  }));
};

/**
 * Envoie un email via l'API Brevo (v3).
 * Lève une erreur si la réponse HTTP n'est pas 2xx.
 */
const sendBrevoEmail = async (payload: BrevoEmailPayload): Promise<void> => {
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
    return jsonResponse(405, { error: "Method not allowed" });
  }

  try {
    const caller = await getCallerContext(request);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new HttpError(400, "Corps JSON invalide.");
    }
    const { memberEmails, directEmails, subject, htmlContent, textContent } = parseRequest(rawBody);

    const canSendDirect = caller.kind === "service" || caller.role === "admin";
    if (directEmails.length > 0 && !canSendDirect) {
      throw new HttpError(403, "directEmails est réservé aux administrateurs.");
    }

    logInfo("received", {
      caller: caller.kind === "service" ? "service-role" : caller.userId,
      memberCount: memberEmails.length,
      directCount: directEmails.length,
      subject,
    });

    const [filteredRecipients, directRecipients] = await Promise.all([
      resolveMemberRecipients(memberEmails, true),
      resolveMemberRecipients(directEmails, false),
    ]);

    // Dédoublonnage : un membre présent dans les deux listes ne reçoit qu'un email.
    const recipientsByEmail = new Map<string, EmailRecipient>();
    for (const recipient of [...filteredRecipients, ...directRecipients]) {
      recipientsByEmail.set(recipient.email, recipient);
    }
    const recipients = [...recipientsByEmail.values()];

    if (recipients.length === 0) {
      logInfo("no_recipients", { reason: "aucun membre autorisé correspondant (ou notifications email désactivées)" });
      return jsonResponse(200, { sent: 0, failed: 0 });
    }

    if (!BREVO_API_KEY) {
      throw new Error("BREVO_API_KEY est manquante — email non envoyé.");
    }

    // Un envoi par destinataire : aucune adresse n'est visible des autres destinataires.
    const results = await Promise.allSettled(
      recipients.map((recipient) =>
        sendBrevoEmail({
          sender: { name: EMAIL_SENDER_NAME, email: EMAIL_SENDER_ADDRESS },
          to: [recipient],
          subject,
          htmlContent,
          ...(textContent ? { textContent } : {}),
        })
      )
    );

    const failures = results
      .map((result, index) => ({ result, email: recipients[index].email }))
      .filter((entry): entry is { result: PromiseRejectedResult; email: string } => entry.result.status === "rejected");

    for (const failure of failures) {
      logError("delivery_failed", failure.result.reason, { recipient: failure.email });
    }

    const sent = recipients.length - failures.length;
    logInfo("completed", { sent, failed: failures.length });

    if (sent === 0) {
      return jsonResponse(502, { error: "Email delivery failed", sent: 0, failed: failures.length });
    }
    return jsonResponse(200, { sent, failed: failures.length });
  } catch (err) {
    if (err instanceof HttpError) {
      logInfo("rejected", { status: err.status, reason: err.message });
      return jsonResponse(err.status, { error: err.message });
    }
    logError("unhandled", err);
    return jsonResponse(500, { error: "Erreur interne." });
  }
});
