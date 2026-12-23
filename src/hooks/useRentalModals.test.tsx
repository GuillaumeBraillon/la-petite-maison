// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeMember, makeRental } from "../test/factories";
import { TestAppProviders } from "../test/renderWithProviders";
import { useAppDataContext } from "../contexts/AppDataContext";
import { useError } from "../contexts/ErrorContext";
import { useRentalModals } from "./useRentalModals";
import { createRental, deleteRental, updateRental } from "../services/apiCrud";
import type { Rental } from "../types";

vi.mock("../services/supabaseClient", () => ({ supabase: {} }));
vi.mock("../services/rentalNotifications", () => ({ notifyPaymentToggled: vi.fn() }));
vi.mock("../services/apiCrud", () => ({ createRental: vi.fn(), updateRental: vi.fn(), deleteRental: vi.fn() }));

const admin = makeMember({ id: "admin-1", role: "admin", isAllowed: true });
const completed = makeRental({ id: "r1", status: "completed", isPaid: false });
const pending = makeRental({ id: "r2", status: "pending", startDate: "2026-08-05T10:00:00.000Z", endDate: "2026-08-09T10:00:00.000Z" });

const setup = (refresh = vi.fn(async () => undefined), currentMember = admin, initialRentals = [completed, pending]) => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <TestAppProviders currentMember={currentMember} members={[currentMember]} initialRentals={initialRentals} refresh={refresh}>
      {children}
    </TestAppProviders>
  );
  const { result } = renderHook(() => ({ modals: useRentalModals(), data: useAppDataContext(), errors: useError() }), { wrapper });
  return { result, refresh };
};

describe("useRentalModals : mise à jour locale après une action (ROADMAP FE-06, OPS-01)", () => {
  beforeEach(() => {
    vi.mocked(createRental).mockReset();
    vi.mocked(updateRental).mockReset();
    vi.mocked(deleteRental).mockReset();
  });

  it("la fiche ouverte affiche le paiement à jour, sans tout recharger", async () => {
    vi.mocked(updateRental).mockImplementation(async (id, updates) => ({ ...completed, id, ...updates }) as Rental);
    const { result, refresh } = setup();

    act(() => result.current.modals.openDetail(completed));
    await act(() => result.current.modals.handleTogglePayment(completed));

    expect(updateRental).toHaveBeenCalledWith("r1", expect.objectContaining({ isPaid: true }));
    expect(result.current.modals.selected?.isPaid).toBe(true);
    expect(result.current.modals.selected?.notes).toMatch(/^Payé le /);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("un changement de statut remplace la location dans la liste", async () => {
    vi.mocked(updateRental).mockImplementation(async (id, updates) => ({ ...pending, id, ...updates }) as Rental);
    const { result } = setup();

    await act(() => result.current.modals.handleStatusChange("r2", "confirmed"));

    expect(updateRental).toHaveBeenCalledWith("r2", { status: "confirmed" }, "pending");
    expect(result.current.data.rentals.find((rental) => rental.id === "r2")?.status).toBe("confirmed");
  });

  it("ne relance pas la mutation si le statut est déjà celui demandé", async () => {
    const { result } = setup();
    await act(() => result.current.modals.handleStatusChange("r2", "pending"));
    expect(updateRental).not.toHaveBeenCalled();
  });

  it("une nouvelle location apparaît dans la liste à sa place", async () => {
    const created = makeRental({ id: "r0", status: "confirmed", startDate: "2026-06-01T10:00:00.000Z", endDate: "2026-06-03T10:00:00.000Z" });
    vi.mocked(createRental).mockResolvedValue(created);
    const { result } = setup();

    act(() => result.current.modals.openCreate());
    await act(() =>
      result.current.modals.handleSubmit({
        startDate: created.startDate,
        endDate: created.endDate,
        ownerId: created.ownerId,
        guestCount: created.guestCount,
        price: created.price,
        status: created.status,
        isPaid: created.isPaid,
      })
    );

    expect(result.current.data.rentals.map((rental) => rental.id)).toEqual(["r0", "r1", "r2"]);
    expect(result.current.modals.formOpen).toBe(false);
  });

  it("une suppression retire la location et ferme la fiche", async () => {
    vi.mocked(deleteRental).mockResolvedValue(undefined);
    const { result } = setup();

    act(() => result.current.modals.openDetail(pending));
    await act(() => result.current.modals.handleDelete(pending));
    expect(result.current.modals.deleteConfirmationOpen).toBe(true);
    await act(() => result.current.modals.confirmDelete());

    expect(deleteRental).toHaveBeenCalledWith("r2");
    expect(result.current.data.rentals.map((rental) => rental.id)).toEqual(["r1"]);
    expect(result.current.modals.selected).toBeNull();
    expect(result.current.modals.detailOpen).toBe(false);
  });

  it("en cas d'échec, la liste ne change pas et l'erreur s'affiche", async () => {
    vi.mocked(updateRental).mockRejectedValue(new Error("Réseau indisponible"));
    const { result } = setup();

    await act(() => result.current.modals.handleStatusChange("r2", "confirmed"));

    expect(result.current.data.rentals.find((rental) => rental.id === "r2")?.status).toBe("pending");
    await waitFor(() => expect(result.current.errors.error?.message).toContain("Réseau indisponible"));
  });
});

describe("useRentalModals : modification par un profil qui ne valide pas (AUDIT C1)", () => {
  const owner = makeMember({ id: "owner-1", role: "owner", isEditor: false });
  const subMember = makeMember({ id: "sub-1", role: "sub_member", ownerId: "owner-1" });

  const editAs = async (member: typeof owner, rental: Rental, values: Partial<Rental>) => {
    vi.mocked(updateRental).mockReset();
    vi.mocked(updateRental).mockImplementation(async (id, updates) => ({ ...rental, id, ...updates }) as Rental);
    const { result } = setup(undefined, member, [rental]);
    act(() => result.current.modals.openEdit(rental));
    await act(() => result.current.modals.handleSubmit({ ...rental, ...values }));
    return result;
  };

  it.each([owner, subMember])("changer le nombre de personnes n'envoie pas le total recalculé par le formulaire ($role)", async (member) => {
    const rental = makeRental({ id: "r3", status: "pending", subMemberId: "sub-1", guestCount: 1, price: 35 });
    await editAs(member, rental, { guestCount: 2, price: 70, totalPrice: 70 });
    expect(updateRental).toHaveBeenCalledWith("r3", { guestCount: 2, price: 70 }, "pending");
  });

  it("changer les dates d'une location confirmée la repasse en attente, au tarif automatique (D2)", async () => {
    const rental = makeRental({ id: "r3", status: "confirmed", price: 50, totalPrice: 50 });
    const endDate = "2026-07-11T10:00:00.000Z";
    await editAs(owner, rental, { endDate, totalPrice: 60 });
    expect(updateRental).toHaveBeenCalledWith("r3", { endDate, price: 60, status: "pending" }, "confirmed");
  });

  it("modifier les notes ne touche pas à un tarif négocié", async () => {
    const rental = makeRental({ id: "r3", status: "pending", price: 50 });
    await editAs(owner, rental, { notes: "Arrivée tardive", price: 70 });
    expect(updateRental).toHaveBeenCalledWith("r3", { notes: "Arrivée tardive" }, "pending");
  });

  it.each([
    ["terminée", makeRental({ id: "r3", status: "completed" })],
    ["payée", makeRental({ id: "r3", status: "confirmed", isPaid: true })],
  ])("location %s : seules les notes partent en base (D8)", async (_label, rental) => {
    await editAs(owner, rental, {
      notes: "Merci",
      guestCount: 5,
      startDate: "2026-07-06T10:00:00.000Z",
      electricityCost: 20,
      actualStartDate: rental.startDate,
    });
    expect(updateRental).toHaveBeenCalledWith("r3", { notes: "Merci" }, rental.status);
  });
});
