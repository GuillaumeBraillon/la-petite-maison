// supabase/functions/process-notification-outbox/index.ts
//
// ROADMAP NOTIF-01, étapes 2 et 3a : traitement « à blanc » de la file `notification_outbox`.
// Pour chaque événement de location, la fonction calcule qui aurait été prévenu (canal, audience,
// type, destinataires) et avec quel message (titre et texte du push, sujet et texte de l'email),
// l'enregistre dans `notification_outbox.result` et le journalise sans adresse email.
// Elle n'envoie RIEN : les notifications partent toujours du navigateur.
// La comparaison des deux pendant quelques jours prépare l'étape 3 (envoi par le serveur).
//
// Appel : POST avec l'en-tête `x-outbox-secret` (secret NOTIFICATION_OUTBOX_SECRET, partagé avec
// le workflow GitHub `notification-outbox.yml`), ou avec la clé service-role.
// Corps facultatif : `{ "limit": 20 }` (événements traités par appel, 100 au plus).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { planRentalNotifications, summarizePlan, type OutboxEvent, type PlanMember } from "../_shared/rentalNotificationPlan.ts";
import { buildPlannedMessages, type PlannedMessage } from "../_shared/rentalNotificationContent.ts";

type OutboxRow = OutboxEvent & {
  id: number;
  rental_id: string;
  created_at: string;
  attempts: number;
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const OUTBOX_SECRET = Deno.env.get("NOTIFICATION_OUTBOX_SECRET") ?? "";
const MEMBER_COLUMNS = "id, email, first_name, last_name, label, role, is_editor, is_allowed, auth_user_id";
const RETENTION_DAYS = 30;
const DEFAULT_LIMIT = 20;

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

const processEvent = async (event: OutboxRow, members: PlanMember[]): Promise<void> => {
  try {
    const plan = planRentalNotifications(event, members);
    const summary = summarizePlan(plan);
    const messages = buildPlannedMessages(event, plan, SUPABASE_URL);
    const missingMessages = messages.filter((message) => message.content === null).length;
    const { error } = await supabase
      .from("notification_outbox")
      .update({
        processed_at: new Date().toISOString(),
        last_error: null,
        result: { mode: "dry_run", ...plan, messages: messages.map(toStoredMessage) },
      })
      .eq("id", event.id);
    if (error) throw error;

    log("info", "outbox-dry-run", {
      outboxId: event.id,
      eventType: event.event_type,
      rentalId: event.rental_id,
      previousStatus: event.previous_status,
      status: event.rental.status,
      hasActor: plan.actorName !== null,
      delayMs: Date.now() - new Date(event.created_at).getTime(),
      deliveries: summary,
      messagesReady: messages.length - missingMessages,
      missingMessages,
    });
    if (missingMessages > 0) log("warn", "outbox-message-missing", { outboxId: event.id, eventType: event.event_type, missingMessages });
  } catch (error) {
    log("error", "outbox-event-failed", { outboxId: event.id, attempts: event.attempts, error: toErrorMessage(error) });
    await supabase
      .from("notification_outbox")
      .update({ last_error: toErrorMessage(error).slice(0, 500) })
      .eq("id", event.id);
  }
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    log("error", "outbox-misconfigured");
    return json(500, { error: "Server misconfigured" });
  }
  if (!isAuthorized(req)) return json(401, { error: "Unauthorized" });

  const limit = await readLimit(req);

  const { data: claimed, error: claimError } = await supabase.rpc("claim_notification_outbox", { batch_size: limit });
  if (claimError) {
    log("error", "outbox-claim-failed", { error: claimError.message });
    return json(500, { error: "Claim failed" });
  }

  const events = (claimed ?? []) as OutboxRow[];
  let processed = 0;

  if (events.length > 0) {
    const { data: members, error: membersError } = await supabase.from("members").select(MEMBER_COLUMNS);
    if (membersError) {
      // Les événements réservés seront repris après le délai de réservation.
      log("error", "outbox-members-failed", { error: membersError.message });
      return json(500, { error: "Members unavailable" });
    }

    for (const event of events) {
      await processEvent(event, (members ?? []) as PlanMember[]);
      processed += 1;
    }
  }

  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { count: purged, error: purgeError } = await supabase
    .from("notification_outbox")
    .delete({ count: "exact" })
    .not("processed_at", "is", null)
    .lt("processed_at", cutoff);
  if (purgeError) log("warn", "outbox-purge-failed", { error: purgeError.message });

  log("info", "outbox-run", { mode: "dry_run", claimed: events.length, processed, purged: purged ?? 0 });
  return json(200, { mode: "dry_run", claimed: events.length, processed, purged: purged ?? 0 });
});
