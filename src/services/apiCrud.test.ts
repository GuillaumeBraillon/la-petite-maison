import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DbRental } from "./dbTypes";

// Faux client Supabase : enregistre les filtres de la requête et renvoie `db.result`.
const db = vi.hoisted(() => ({
  filters: [] as [string, unknown][],
  payload: undefined as unknown,
  result: { data: null as unknown, error: null as unknown },
  /** Résultat du `select().single()` de lecture (deleteRental) */
  readResult: { data: null as unknown, error: null as unknown },
  /** Lignes renvoyées par `delete().select()` */
  deleteResult: { data: [] as unknown[], error: null as unknown },
  isDelete: false,
  removeFile: vi.fn(async () => ({ error: null })),
}));

vi.mock("./supabaseClient", () => {
  const builder = {
    update: (payload: unknown) => {
      db.payload = payload;
      return builder;
    },
    delete: () => {
      db.isDelete = true;
      return builder;
    },
    eq: (column: string, value: unknown) => {
      db.filters.push([column, value]);
      return builder;
    },
    // `delete().eq().select()` est attendu directement (thenable) ; sinon la chaîne continue.
    select: () => (db.isDelete ? Promise.resolve(db.deleteResult) : builder),
    maybeSingle: async () => db.result,
    single: async () => db.readResult,
  };
  return { supabase: { from: () => builder, storage: { from: () => ({ remove: db.removeFile }) } } };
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

const { deleteMember, deleteOwnerContributionSchedule, deletePublicPageImage, deleteRental, deleteSuggestionMessage, updateRental } = await import("./apiCrud");
const { notifyDeletedRental, notifyStatusChange } = await import("./rentalNotifications");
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
    db.isDelete = false;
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

describe("deleteRental (ROADMAP DATA-08)", () => {
  beforeEach(() => {
    db.filters = [];
    db.isDelete = false;
    db.readResult = { data: dbRental, error: null };
    vi.clearAllMocks();
  });

  it("notifie la suppression quand la ligne est bien supprimée", async () => {
    db.deleteResult = { data: [{ id: "r-1" }], error: null };
    await deleteRental("r-1");
    expect(notifyDeletedRental).toHaveBeenCalledTimes(1);
  });

  it("signale une suppression refusée par la base, sans notifier", async () => {
    db.deleteResult = { data: [], error: null };
    await expect(deleteRental("r-1")).rejects.toThrow(SERVICE_ERROR_MESSAGES.rentalNotDeleted);
    expect(notifyDeletedRental).not.toHaveBeenCalled();
  });
});

describe("deleteMember", () => {
  beforeEach(() => {
    db.filters = [];
    db.isDelete = false;
  });

  it("réussit quand la ligne est bien supprimée", async () => {
    db.deleteResult = { data: [{ id: "m-1" }], error: null };
    await expect(deleteMember("m-1")).resolves.toBeUndefined();
    expect(db.filters).toEqual([["id", "m-1"]]);
  });

  it("signale une suppression refusée par la base au lieu d'annoncer un succès", async () => {
    db.deleteResult = { data: [], error: null };
    await expect(deleteMember("m-1")).rejects.toThrow(SERVICE_ERROR_MESSAGES.memberNotDeleted);
  });
});

describe("suppressions refusées par la base (AUDIT M12)", () => {
  const image = { id: "img-1", storagePath: "a.png", publicUrl: "", position: 0, createdAt: "2026-01-01T00:00:00.000Z" };

  beforeEach(() => {
    db.isDelete = false;
    db.removeFile.mockClear();
  });

  it.each([
    ["échéancier", () => deleteOwnerContributionSchedule("s-1"), SERVICE_ERROR_MESSAGES.contributionScheduleNotDeleted],
    ["photo", () => deletePublicPageImage(image), SERVICE_ERROR_MESSAGES.publicPageImageNotDeleted],
    ["suggestion", () => deleteSuggestionMessage("m-1"), SERVICE_ERROR_MESSAGES.suggestionNotDeleted],
  ])("%s : signalée, sans effacer de fichier", async (_label, remove, message) => {
    db.deleteResult = { data: [], error: null };
    await expect(remove()).rejects.toThrow(message);
    expect(db.removeFile).not.toHaveBeenCalled();
  });

  it("une photo vraiment supprimée retire aussi son fichier", async () => {
    db.deleteResult = { data: [{ id: "img-1" }], error: null };
    await deletePublicPageImage(image);
    expect(db.removeFile).toHaveBeenCalledWith(["a.png"]);
  });
});
