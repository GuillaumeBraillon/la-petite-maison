// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ calls: [] as string[], upsert: vi.fn(), remove: vi.fn(), signOut: vi.fn() }));

vi.mock("./supabaseClient", () => ({
  supabase: {
    from: () => ({ upsert: db.upsert, delete: () => ({ eq: db.remove }) }),
    auth: { signOut: db.signOut },
  },
}));

const makeSubscription = (endpoint: string) => ({
  endpoint,
  getKey: () => new Uint8Array([1, 2, 3]).buffer,
  unsubscribe: vi.fn(async () => {
    db.calls.push(`unsubscribe ${endpoint}`);
    return true;
  }),
});

const pushManager = { getSubscription: vi.fn(), subscribe: vi.fn() };
const getRegistration = vi.fn();

beforeEach(() => {
  vi.stubEnv("VITE_VAPID_PUBLIC_KEY", "AAAA");
  vi.resetModules();
  db.calls.length = 0;
  db.upsert.mockReset().mockResolvedValue({ error: null });
  db.remove.mockReset().mockImplementation(async (column: string, value: string) => {
    db.calls.push(`delete ${column}=${value}`);
    return { error: null };
  });
  db.signOut.mockReset().mockImplementation(async () => {
    db.calls.push("signOut");
  });
  pushManager.getSubscription.mockReset().mockResolvedValue(null);
  pushManager.subscribe.mockReset().mockImplementation(async () => makeSubscription("https://push/new"));
  getRegistration.mockReset().mockResolvedValue({ pushManager });
  vi.stubGlobal("Notification", { permission: "granted", requestPermission: async () => "granted" });
  vi.stubGlobal("PushManager", class {});
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { ready: Promise.resolve({ pushManager }), getRegistration } });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  Reflect.deleteProperty(navigator, "serviceWorker");
});

describe("déconnexion sur un appareil partagé (AUDIT I7)", () => {
  it("désabonne cet appareil seulement, avant de fermer la session", async () => {
    pushManager.getSubscription.mockResolvedValue(makeSubscription("https://push/old"));
    const { signOut } = await import("./authService");
    await signOut();
    expect(db.calls).toEqual(["unsubscribe https://push/old", "delete endpoint=https://push/old", "signOut"]);
  });

  it("ne supprime aucun abonnement si l'appareil n'est pas abonné", async () => {
    const { signOut } = await import("./authService");
    await signOut();
    expect(db.calls).toEqual(["signOut"]);
  });

  it("déconnecte même si le désabonnement échoue", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    getRegistration.mockRejectedValue(new Error("indisponible"));
    const { signOut } = await import("./authService");
    await signOut();
    expect(db.calls).toEqual(["signOut"]);
  });

  it("déconnecte même si le désabonnement ne répond pas", async () => {
    vi.useFakeTimers();
    getRegistration.mockReturnValue(new Promise(() => undefined));
    const { signOut } = await import("./authService");
    const done = signOut();
    await vi.advanceTimersByTimeAsync(3000);
    await done;
    expect(db.calls).toEqual(["signOut"]);
  });
});

describe("subscribeToPush sur un appareil partagé (AUDIT I7)", () => {
  it("remplace l'abonnement qui appartient au compte précédent", async () => {
    const previous = makeSubscription("https://push/old");
    pushManager.getSubscription.mockResolvedValue(previous);
    db.upsert.mockResolvedValueOnce({ error: { code: "42501", message: "row-level security" } });
    const { subscribeToPush } = await import("./pushNotifications");
    await subscribeToPush("user-2");

    expect(previous.unsubscribe).toHaveBeenCalledTimes(1);
    expect(db.upsert).toHaveBeenCalledTimes(2);
    expect(db.upsert).toHaveBeenLastCalledWith(expect.objectContaining({ user_id: "user-2", endpoint: "https://push/new" }), { onConflict: "endpoint" });
  });

  it("garde l'abonnement et signale les autres erreurs", async () => {
    const previous = makeSubscription("https://push/old");
    pushManager.getSubscription.mockResolvedValue(previous);
    db.upsert.mockResolvedValue({ error: { code: "08006", message: "réseau" } });
    const { subscribeToPush } = await import("./pushNotifications");

    await expect(subscribeToPush("user-1")).rejects.toMatchObject({ code: "08006" });
    expect(previous.unsubscribe).not.toHaveBeenCalled();
  });
});
