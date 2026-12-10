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

const setup = (refresh = vi.fn(async () => undefined)) => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <TestAppProviders currentMember={admin} members={[admin]} initialRentals={[completed, pending]} refresh={refresh}>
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
