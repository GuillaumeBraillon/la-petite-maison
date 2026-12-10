import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DbRental } from "./dbTypes";

// Faux client Supabase : enregistre les filtres de la requête et renvoie `db.result`.
const db = vi.hoisted(() => ({
  filters: [] as [string, unknown][],
  payload: undefined as unknown,
  result: { data: null as unknown, error: null as unknown },
}));

vi.mock("./supabaseClient", () => {
  const builder = {
    update: (payload: unknown) => {
      db.payload = payload;
      return builder;
    },
    eq: (column: string, value: unknown) => {
      db.filters.push([column, value]);
      return builder;
    },
    select: () => builder,
    maybeSingle: async () => db.result,
  };
  return { supabase: { from: () => builder } };
});

vi.mock("./rentalNotifications", () => ({
  notifyNewRental: vi.fn(),
  notifyStatusChange: vi.fn(),
  notifyCompleted: vi.fn(),
  notifyDeletedRental: vi.fn(),
}));

vi.mock("./emailNotifications", () => ({
  notifyEmailNewRental: vi.fn(),
  notifyEmailStatusChange: vi.fn(),
  notifyEmailCompleted: vi.fn(),
  notifyEmailDeletedRental: vi.fn(),
}));

const { updateRental } = await import("./apiCrud");
const { notifyStatusChange } = await import("./rentalNotifications");
const { SERVICE_ERROR_MESSAGES } = await import("./messageCatalog");

const dbRental: DbRental = {
  id: "r-1",
  start_date: "2026-07-05T10:00:00.000Z",
  end_date: "2026-07-12T10:00:00.000Z",
  owner_id: "owner-1",
  sub_member_id: null,
  guest_count: 2,
  price: 70,
  status: "confirmed",
  notes: null,
  electricity_cost: null,
  total_price: null,
  actual_start_date: null,
  actual_end_date: null,
  is_paid: false,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
};

describe("updateRental (ROADMAP DATA-03)", () => {
  beforeEach(() => {
    db.filters = [];
    db.payload = undefined;
    db.result = { data: dbRental, error: null };
    vi.clearAllMocks();
  });

  it("ne met à jour le statut que si la base a encore le statut précédent", async () => {
    await updateRental("r-1", { status: "confirmed" }, "pending");
    expect(db.filters).toEqual([
      ["id", "r-1"],
      ["status", "pending"],
    ]);
    expect(notifyStatusChange).toHaveBeenCalledTimes(1);
  });

  it("signale un conflit et ne notifie personne si le statut a changé entre-temps", async () => {
    db.result = { data: null, error: null };
    await expect(updateRental("r-1", { status: "confirmed" }, "pending")).rejects.toThrow(SERVICE_ERROR_MESSAGES.rentalStatusConflict);
    expect(notifyStatusChange).not.toHaveBeenCalled();
  });

  it("ne notifie pas quand le statut ne change pas", async () => {
    await updateRental("r-1", { status: "confirmed", notes: "x" }, "confirmed");
    expect(db.filters).toEqual([["id", "r-1"]]);
    expect(notifyStatusChange).not.toHaveBeenCalled();
  });

  it("signale une location introuvable ou non modifiable", async () => {
    db.result = { data: null, error: null };
    await expect(updateRental("r-1", { notes: "x" })).rejects.toThrow(SERVICE_ERROR_MESSAGES.rentalNotUpdated);
  });
});
