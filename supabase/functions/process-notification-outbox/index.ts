// supabase/functions/process-notification-outbox/index.ts
//
// ROADMAP NOTIF-01, étapes 2, 3a et 3b : traitement de la file `notification_outbox`.
// Pour chaque événement de location, la fonction calcule qui doit être prévenu (canal, audience,
// type, destinataires) et avec quel message, l'enregistre dans `notification_outbox.result` et
// le journalise sans adresse email.
//
// Envoi : selon le secret NOTIFICATION_OUTBOX_MODE (`_shared/notificationDispatch.ts`).
//   - absent, `dry_run` ou inconnu : RIEN n'est envoyé, les notifications partent du navigateur ;
//   - `test` : tout part vers le seul membre NOTIFICATION_OUTBOX_TEST_EMAIL ;
//   - `live` : envoi réel. À n'activer qu'avec la version de l'app qui n'envoie plus rien
//     elle-même, sinon la famille reçoit tout en double.
//
// Appel : POST avec l'en-tête `x-outbox-secret` (secret NOTIFICATION_OUTBOX_SECRET, partagé avec
// le workflow GitHub `notification-outbox.yml`), ou avec la clé service-role.
// Corps facultatif : `{ "limit": 20 }` (événements traités par appel, 100 au plus).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { planRentalNotifications, summarizePlan, type OutboxEvent, type PlanMember } from "../_shared/rentalNotificationPlan.ts";
import { buildPlannedMessages, type PlannedMessage } from "../_shared/rentalNotificationContent.ts";
import {
  buildSendRequests,
  canDispatchEvent,
  dispatchRequests,
  readDispatchProgress,
  resolveOutboxMode,
  type ModeSettings,
  type SendRequest,
} from "../_shared/notificationDispatch.ts";

type OutboxRow = OutboxEvent & {
  id: number;
  rental_id: string;
  created_at: string;
  attempts: number;
  result: unknown;
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const OUTBOX_SECRET = Deno.env.get("NOTIFICATION_OUTBOX_SECRET") ?? "";
const MEMBER_COLUMNS = "id, email, first_name, last_name, label, role, is_editor, is_allowed, auth_user_id";
const RETENTION_DAYS = 30;
const DEFAULT_LIMIT = 20;
/** Même limite que `claim_notification_outbox` : ensuite, l'événement n'est plus repris. */
const MAX_ATTEMPTS = 5;
const SEND_TIMEOUT_MS = 15_000;
/**
 * Aucun nouvel événement n'est commencé après ce délai. Avec 8 envois de 15 s au plus, un passage finit
 * avant les 5 minutes au bout desquelles un autre appel pourrait reprendre les mêmes événements.
 */
const RUN_BUDGET_MS = 120_000;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const json = (status: number, body: Record<string, unknown>): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const log = (level: "info" | "warn" | "error", event: string, meta: Record<string, unknown> = {}): void => {
  const line = JSON.stringify({ level, event, ...meta });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
};

const toErrorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Comparaison en temps constant, comme `notify-deploy`. */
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

const isAuthorized = (req: Request): boolean => {
  if (OUTBOX_SECRET && secretsMatch(req.headers.get("x-outbox-secret") ?? "", OUTBOX_SECRET)) return true;
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  return Boolean(SUPABASE_SERVICE_ROLE_KEY) && secretsMatch(bearer, SUPABASE_SERVICE_ROLE_KEY);
};

const readLimit = async (req: Request): Promise<number> => {
  try {
    const body = (await req.json()) as { limit?: unknown };
    const limit = typeof body.limit === "number" && Number.isFinite(body.limit) ? Math.trunc(body.limit) : DEFAULT_LIMIT;
    return Math.min(Math.max(limit, 1), 100);
  } catch {
    return DEFAULT_LIMIT;
  }
};

/** Message enregistré dans `result` : le texte, sans le HTML de l'email (déjà vérifié par le test de parité). */
const toStoredMessage = ({ delivery, content }: PlannedMessage): Record<string, unknown> => {
  const base = { channel: delivery.channel, audience: delivery.audience, type: delivery.type };
  if (content?.channel === "push") return { ...base, title: content.push.title, body: content.push.body };
  if (content?.channel === "email") return { ...base, subject: content.email.subject, text: content.email.textContent };
  return { ...base, missing: true };
};

/** Appel interne de `send-push` ou `send-email`, avec la clé service-role. */
const callSendFunction = async (request: SendRequest): Promise<{ status: number; body: unknown }> => {
  try {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/${request.functionName}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` },
      body: JSON.stringify(request.body),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    return { status: response.status, body: await response.json().catch(() => null) };
  } catch (error) {
    log("warn", "outbox-send-unreachable", { delivery: request.key, error: toErrorMessage(error) });
    throw error;
  }
};

const updateEvent = async (id: number, values: Record<string, unknown>): Promise<void> => {
  const { error } = await supabase.from("notification_outbox").update(values).eq("id", id);
  if (error) throw error;
};

/** Renvoie true si l'événement est terminé, false s'il doit être repris. */
const processEvent = async (event: OutboxRow, members: PlanMember[], settings: ModeSettings): Promise<boolean> => {
  try {
    const plan = planRentalNotifications(event, members);
    const messages = buildPlannedMessages(event, plan, SUPABASE_URL);
    const missingMessages = messages.filter((message) => message.content === null).length;
    if (missingMessages > 0) log("warn", "outbox-message-missing", { outboxId: event.id, eventType: event.event_type, missingMessages });

    const previous = readDispatchProgress(event.result);
    const delayMs = Date.now() - new Date(event.created_at).getTime();
    const decision = canDispatchEvent(settings.mode, previous, delayMs);
    let done = previous?.done ?? {};

    if (decision === "send") {
      const dispatch = await dispatchRequests(buildSendRequests(messages, settings), previous, {
        send: callSendFunction,
        saveProgress: (progress) => updateEvent(event.id, { result: { mode: settings.mode, done: progress } }),
      });
      done = dispatch.done;
      // L'événement reste dans la file : seuls les envois manquants seront refaits.
      if (dispatch.failures.length > 0) throw new Error(`Envois à refaire : ${dispatch.failures.join(", ")}`);
    }

    await updateEvent(event.id, {
      processed_at: new Date().toISOString(),
      last_error: null,
      result: { mode: settings.mode, decision, ...plan, messages: messages.map(toStoredMessage), done },
    });

    log("info", decision === "dry_run" ? "outbox-dry-run" : decision === "send" ? "outbox-sent" : "outbox-skipped", {
      outboxId: event.id,
      mode: settings.mode,
      decision,
      eventType: event.event_type,
      rentalId: event.rental_id,
      previousStatus: event.previous_status,
      status: event.rental.status,
      hasActor: plan.actorName !== null,
      delayMs,
      deliveries: summarizePlan(plan),
      messagesReady: messages.length - missingMessages,
      missingMessages,
      done,
    });
    return true;
  } catch (error) {
    const abandoned = event.attempts >= MAX_ATTEMPTS;
    log("error", abandoned ? "outbox-event-abandoned" : "outbox-event-failed", {
      outboxId: event.id,
      attempts: event.attempts,
      error: toErrorMessage(error),
    });
    await supabase
      .from("notification_outbox")
      .update({ last_error: toErrorMessage(error).slice(0, 500) })
      .eq("id", event.id);
    return false;
  }
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    log("error", "outbox-misconfigured");
    return json(500, { error: "Server misconfigured" });
  }
  if (!isAuthorized(req)) return json(401, { error: "Unauthorized" });

  const startedAt = Date.now();
  const limit = await readLimit(req);

  // Lus avant la réservation : une erreur ici ne consomme pas de tentative.
  const { data: memberRows, error: membersError } = await supabase.from("members").select(MEMBER_COLUMNS);
  if (membersError) {
    log("error", "outbox-members-failed", { error: membersError.message });
    return json(500, { error: "Members unavailable" });
  }
  const members = (memberRows ?? []) as PlanMember[];
  const settings = resolveOutboxMode(Deno.env.get("NOTIFICATION_OUTBOX_MODE"), Deno.env.get("NOTIFICATION_OUTBOX_TEST_EMAIL"), members);
  if (settings.warning) log("warn", "outbox-mode-refused", { reason: settings.warning });

  const { data: claimed, error: claimError } = await supabase.rpc("claim_notification_outbox", { batch_size: limit });
  if (claimError) {
    log("error", "outbox-claim-failed", { error: claimError.message });
    return json(500, { error: "Claim failed" });
  }

  const events = ((claimed ?? []) as OutboxRow[]).sort((a, b) => a.id - b.id);
  let processed = 0;
  let failed = 0;

  for (const event of events) {
    // Les événements restants seront repris au passage suivant.
    if (Date.now() - startedAt > RUN_BUDGET_MS) break;
    if (await processEvent(event, members, settings)) processed += 1;
    else failed += 1;
  }

  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { count: purged, error: purgeError } = await supabase
    .from("notification_outbox")
    .delete({ count: "exact" })
    .not("processed_at", "is", null)
    .lt("processed_at", cutoff);
  if (purgeError) log("warn", "outbox-purge-failed", { error: purgeError.message });

  const summary = { mode: settings.mode, claimed: events.length, processed, failed, purged: purged ?? 0 };
  log("info", "outbox-run", summary);
  return json(200, summary);
});
