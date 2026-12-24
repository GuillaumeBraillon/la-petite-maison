import { describe, expect, it, vi } from "vitest";
import {
  buildSendRequests,
  canDispatchEvent,
  dispatchRequests,
  MAX_EVENT_AGE_MS,
  readDispatchProgress,
  resolveOutboxMode,
  toDeliveryResult,
  type DeliveryResult,
  type ModeSettings,
  type SendRequest,
} from "./notificationDispatch.ts";
import { buildPlannedMessages } from "./rentalNotificationContent.ts";
import { planRentalNotifications, type OutboxEvent, type PlanMember } from "./rentalNotificationPlan.ts";

const member = (id: string, overrides: Partial<PlanMember> = {}): PlanMember => ({
  id,
  email: `${id}@example.com`,
  first_name: "Prénom",
  last_name: id,
  role: "owner",
  is_editor: false,
  is_allowed: true,
  auth_user_id: `auth-${id}`,
  ...overrides,
});

const MEMBERS = [member("admin", { role: "admin" }), member("owner"), member("other"), member("sub", { role: "sub_member" })];

const EVENT: OutboxEvent = {
  event_type: "rental_created",
  previous_status: null,
  actor_auth_user_id: "auth-sub",
  rental: {
    id: "r1",
    owner_id: "owner",
    sub_member_id: "sub",
    status: "pending",
    is_paid: false,
    start_date: "2027-07-01T10:00:00Z",
    end_date: "2027-07-05T10:00:00Z",
    guest_count: 2,
    price: 100,
  },
};

const MESSAGES = buildPlannedMessages(EVENT, planRentalNotifications(EVENT, MEMBERS));
const LIVE: ModeSettings = { mode: "live", testEmail: null, warning: null };
const TEST: ModeSettings = { mode: "test", testEmail: "admin@example.com", warning: null };
const SENT: DeliveryResult = { outcome: "sent", status: 200, sent: 1, failed: 0 };

describe("resolveOutboxMode", () => {
  it.each([undefined, "", "  ", "dry_run"])("reste à blanc sans avertir pour %j", (raw) => {
    expect(resolveOutboxMode(raw, "admin@example.com", MEMBERS)).toEqual({ mode: "dry_run", testEmail: null, warning: null });
  });

  it.each(["true", "prod", "réel"])("reste à blanc et avertit pour la valeur inconnue %j", (raw) => {
    expect(resolveOutboxMode(raw, undefined, MEMBERS)).toMatchObject({ mode: "dry_run", warning: "unknown_mode" });
  });

  it("accepte le mode réel, sans destinataire de test", () => {
    expect(resolveOutboxMode(" Live ", "admin@example.com", MEMBERS)).toEqual(LIVE);
  });

  it("accepte le mode test pour un membre autorisé", () => {
    expect(resolveOutboxMode("test", " Admin@Example.com ", MEMBERS)).toEqual(TEST);
  });

  it.each([undefined, "", "inconnu@example.com", "bloque@example.com"])("refuse le mode test avec le destinataire %j", (email) => {
    const members = [...MEMBERS, member("bloque", { is_allowed: false })];
    expect(resolveOutboxMode("test", email, members)).toEqual({ mode: "dry_run", testEmail: null, warning: "invalid_test_recipient" });
  });
});

describe("canDispatchEvent", () => {
  it("envoie un événement récent", () => {
    expect(canDispatchEvent("live", null, 1000)).toBe("send");
    expect(canDispatchEvent("live", { mode: "live", done: {} }, 1000)).toBe("send");
  });

  it("n'envoie rien à blanc, même après un début d'envoi", () => {
    expect(canDispatchEvent("dry_run", { mode: "live", done: {} }, 1000)).toBe("dry_run");
  });

  it("n'envoie jamais à la famille un événement commencé en test", () => {
    expect(canDispatchEvent("live", { mode: "test", done: {} }, 1000)).toBe("mode_changed");
  });

  it("écarte un événement trop ancien ou sans date lisible", () => {
    expect(canDispatchEvent("live", null, MAX_EVENT_AGE_MS + 1)).toBe("expired");
    expect(canDispatchEvent("live", null, Number.NaN)).toBe("expired");
  });
});

describe("buildSendRequests", () => {
  it("ne prépare aucun envoi à blanc, ni en test sans destinataire", () => {
    expect(buildSendRequests(MESSAGES, { mode: "dry_run", testEmail: null, warning: null })).toEqual([]);
    expect(buildSendRequests(MESSAGES, { mode: "test", testEmail: null, warning: null })).toEqual([]);
  });

  it("en réel, garde les destinataires et les textes du plan", () => {
    const requests = buildSendRequests(MESSAGES, LIVE);
    expect(requests.map((request) => request.body.memberEmails)).toEqual(MESSAGES.map((message) => message.delivery.recipients));
    expect(new Set(requests.map((request) => request.key)).size).toBe(8);
    const [push, email] = [MESSAGES[0].content, MESSAGES[4].content];
    expect(requests[0]).toMatchObject({ functionName: "send-push", body: { payload: push?.channel === "push" ? push.push : null } });
    expect(requests[4]).toMatchObject({ functionName: "send-email", body: email?.channel === "email" ? email.email : {} });
  });

  it("en test, tout part vers le seul compte de test, avec l'audience en préfixe", () => {
    const requests = buildSendRequests(MESSAGES, TEST);
    expect(requests).toHaveLength(8);
    for (const request of requests) expect(request.body.memberEmails).toEqual(["admin@example.com"]);
    expect(JSON.stringify(requests)).not.toMatch(/(owner|other|sub)@example\.com/);
    expect((requests[0].body.payload as { title: string }).title).toMatch(/^\[Test : propriétaire\] /);
    expect(requests[5].body.subject).toMatch(/^\[Test : Famille & Amis\] /);
  });
});

describe("toDeliveryResult", () => {
  it("accepte un succès, même partiel, et garde les compteurs", () => {
    expect(toDeliveryResult(200, { sent: 2, failed: 1 })).toEqual({ outcome: "sent", status: 200, sent: 2, failed: 1 });
    expect(toDeliveryResult(200, null)).toEqual({ outcome: "sent", status: 200, sent: null, failed: null });
  });

  it("ne réessaie pas une demande refusée (400), mais réessaie les autres erreurs", () => {
    expect(toDeliveryResult(400, { message: "Aucun destinataire" })?.outcome).toBe("rejected");
    for (const status of [401, 403, 404, 429, 500, 502]) expect(toDeliveryResult(status, null)).toBeNull();
  });
});

describe("dispatchRequests", () => {
  const requests = buildSendRequests(MESSAGES, LIVE).slice(0, 3);

  it("enregistre l'avancement après chaque envoi", async () => {
    const saveProgress = vi.fn(async (_done: Record<string, DeliveryResult>) => {});
    const { done, failures } = await dispatchRequests(requests, null, { send: async () => ({ status: 200, body: { sent: 1, failed: 0 } }), saveProgress });
    expect(failures).toEqual([]);
    expect(Object.keys(done)).toEqual(["push:owner", "push:sub_member", "push:validator"]);
    expect(saveProgress.mock.calls.map(([progress]) => Object.keys(progress).length)).toEqual([1, 2, 3]);
  });

  it("continue après un échec, puis ne refait que l'envoi manquant", async () => {
    const saveProgress = async (): Promise<void> => {};
    const first = await dispatchRequests(requests, null, {
      send: async (request) => {
        if (request.key === "push:owner") throw new Error("délai dépassé");
        return { status: request.key === "push:sub_member" ? 500 : 200, body: null };
      },
      saveProgress,
    });
    expect(first.failures).toEqual(["push:owner (sans réponse)", "push:sub_member (HTTP 500)"]);

    const send = vi.fn(async (_request: SendRequest) => ({ status: 200, body: null }));
    const second = await dispatchRequests(requests, { mode: "live", done: first.done }, { send, saveProgress });
    expect(send.mock.calls.map(([request]) => request.key)).toEqual(["push:owner", "push:sub_member"]);
    expect(second.failures).toEqual([]);
  });
});

describe("readDispatchProgress", () => {
  it("relit un envoi commencé, et ignore le reste", () => {
    expect(readDispatchProgress({ mode: "live", done: { "push:owner": SENT } })).toEqual({ mode: "live", done: { "push:owner": SENT } });
    for (const value of [null, "x", [], {}, { mode: "live" }, { mode: "dry_run", done: {} }]) expect(readDispatchProgress(value)).toBeNull();
  });
});
