/**
 * notificationDispatch.ts — Envoi des messages de la file `notification_outbox` (ROADMAP NOTIF-01, étape 3b).
 *
 * Code pur : l'appel HTTP et l'enregistrement en base sont fournis par `process-notification-outbox`,
 * ce qui permet de tester ici, avec Vitest, qui reçoit quoi dans chaque mode.
 *
 * Trois modes, choisis par le secret `NOTIFICATION_OUTBOX_MODE` :
 * - `dry_run` (par défaut, et pour toute valeur inconnue) : rien n'est envoyé ;
 * - `test` : chaque message part vers le seul membre `NOTIFICATION_OUTBOX_TEST_EMAIL`, avec un préfixe ;
 * - `live` : les vrais destinataires reçoivent les messages.
 */

import { normalizePlanEmail, type NotificationChannel, type PlanMember, type RecipientAudience } from "./rentalNotificationPlan.ts";
import type { PlannedMessage } from "./rentalNotificationContent.ts";

export type OutboxMode = "dry_run" | "test" | "live";

export type ModeSettings = {
  mode: OutboxMode;
  /** Seul destinataire du mode test (null dans les autres modes). */
  testEmail: string | null;
  /** Réglage refusé : la fonction reste à blanc et le signale dans ses journaux. */
  warning: "unknown_mode" | "invalid_test_recipient" | null;
};

/** Au-delà, un événement n'est plus envoyé : une notification trop tardive induirait en erreur. */
export const MAX_EVENT_AGE_MS = 24 * 60 * 60 * 1000;

const DRY_RUN: ModeSettings = { mode: "dry_run", testEmail: null, warning: null };

/** Mode demandé par les secrets. Au moindre doute, rien n'est envoyé. */
export const resolveOutboxMode = (rawMode: string | undefined, rawTestEmail: string | undefined, members: PlanMember[]): ModeSettings => {
  const mode = rawMode?.trim().toLowerCase() || "dry_run";
  if (mode === "dry_run") return DRY_RUN;
  if (mode === "live") return { mode, testEmail: null, warning: null };
  if (mode !== "test") return { ...DRY_RUN, warning: "unknown_mode" };

  const testEmail = normalizePlanEmail(rawTestEmail);
  const isAllowedMember = testEmail !== null && members.some((member) => member.is_allowed === true && normalizePlanEmail(member.email) === testEmail);
  return isAllowedMember ? { mode, testEmail, warning: null } : { ...DRY_RUN, warning: "invalid_test_recipient" };
};

export type DeliveryKey = `${NotificationChannel}:${RecipientAudience}`;

/** Ce qui est gardé dans `notification_outbox.result` entre deux tentatives. */
export type DispatchProgress = { mode: OutboxMode; done: Record<string, DeliveryResult> };

/** `sent` : accepté par la fonction d'envoi ; `rejected` : refusé pour de bon (par exemple, membre sans compte lié). */
export type DeliveryResult = { outcome: "sent" | "rejected"; status: number; sent: number | null; failed: number | null };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const toCount = (value: unknown): number | null => (typeof value === "number" ? value : null);

/** Relit l'avancement d'une tentative précédente ; null si l'événement n'a jamais commencé à partir. */
export const readDispatchProgress = (result: unknown): DispatchProgress | null => {
  if (!isRecord(result) || !isRecord(result.done)) return null;
  if (result.mode !== "test" && result.mode !== "live") return null;
  return { mode: result.mode, done: result.done as Record<string, DeliveryResult> };
};

/**
 * Un événement commencé en test ne part jamais vers la famille, même si le mode réel est activé entre deux
 * tentatives : le navigateur l'a déjà annoncé. Revenir à blanc arrête aussi les nouvelles tentatives.
 */
export const canDispatchEvent = (mode: OutboxMode, previous: DispatchProgress | null, ageMs: number): "send" | "dry_run" | "mode_changed" | "expired" => {
  if (mode === "dry_run") return "dry_run";
  if (previous && previous.mode !== mode) return "mode_changed";
  // `!(…)` : une date illisible (NaN) compte comme expirée.
  if (!(ageMs <= MAX_EVENT_AGE_MS)) return "expired";
  return "send";
};

const AUDIENCE_LABELS: Record<RecipientAudience, string> = {
  owner: "propriétaire",
  sub_member: "Famille & Amis",
  validator: "validateurs",
  observer: "autres propriétaires",
};

export type SendRequest = { key: DeliveryKey; functionName: "send-push" | "send-email"; body: Record<string, unknown> };

/** Appels à faire pour un événement, au format de `send-push` et `send-email`. */
export const buildSendRequests = (messages: PlannedMessage[], settings: ModeSettings): SendRequest[] => {
  if (settings.mode === "dry_run") return [];
  const requests: SendRequest[] = [];
  for (const { delivery, content } of messages) {
    if (!content) continue;
    if (settings.mode === "test" && !settings.testEmail) continue;
    const memberEmails = settings.mode === "test" ? [settings.testEmail] : delivery.recipients;
    const prefix = settings.mode === "test" ? `[Test : ${AUDIENCE_LABELS[delivery.audience]}] ` : "";
    const key: DeliveryKey = `${delivery.channel}:${delivery.audience}`;
    if (content.channel === "push") {
      requests.push({ key, functionName: "send-push", body: { payload: { ...content.push, title: prefix + content.push.title }, memberEmails } });
    } else {
      const { subject, htmlContent, textContent } = content.email;
      requests.push({ key, functionName: "send-email", body: { memberEmails, subject: prefix + subject, htmlContent, textContent } });
    }
  }
  return requests;
};

/** Réponse d'une fonction d'envoi → résultat définitif, ou null s'il faut réessayer. */
export const toDeliveryResult = (status: number, body: unknown): DeliveryResult | null => {
  const counts = isRecord(body) ? { sent: toCount(body.sent), failed: toCount(body.failed) } : { sent: null, failed: null };
  // Un échec partiel n'est pas réessayé : ceux qui ont reçu le message le recevraient une deuxième fois.
  if (status >= 200 && status < 300) return { outcome: "sent", status, ...counts };
  if (status === 400) return { outcome: "rejected", status, ...counts };
  return null;
};

export type DispatchDeps = {
  /** Appelle la fonction d'envoi. Lève une erreur si elle ne répond pas. */
  send: (request: SendRequest) => Promise<{ status: number; body: unknown }>;
  /** Enregistre l'avancement après chaque envoi, pour ne pas le refaire à la tentative suivante. */
  saveProgress: (done: Record<string, DeliveryResult>) => Promise<void>;
};

/**
 * Envoie les messages un par un, sans refaire ceux d'une tentative précédente. Un échec n'arrête pas les suivants.
 * Limite connue : si la fonction s'arrête entre un envoi et son enregistrement, ou si la réponse se perd,
 * ce message-là part deux fois. C'est préférable à une demande dont personne n'est prévenu.
 */
export const dispatchRequests = async (
  requests: SendRequest[],
  previous: DispatchProgress | null,
  deps: DispatchDeps
): Promise<{ done: Record<string, DeliveryResult>; failures: string[] }> => {
  const done: Record<string, DeliveryResult> = { ...previous?.done };
  const failures: string[] = [];
  for (const request of requests) {
    if (done[request.key]) continue;
    let result: DeliveryResult | null = null;
    let reason = "sans réponse";
    try {
      const response = await deps.send(request);
      result = toDeliveryResult(response.status, response.body);
      reason = `HTTP ${response.status}`;
    } catch {
      // Le détail de l'erreur est journalisé par l'appelant.
    }
    if (!result) {
      failures.push(`${request.key} (${reason})`);
      continue;
    }
    done[request.key] = result;
    await deps.saveProgress({ ...done });
  }
  return { done, failures };
};
