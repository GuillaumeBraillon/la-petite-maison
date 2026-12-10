// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makeMember, makeRental } from "../../test/factories";
import { RENTAL_STATUS_LABEL_MAP } from "../../services/rentalStatus";
import type { Rental, RentalStatus } from "../../types";
import { RentalDetail } from "./RentalDetail";

const owner = makeMember({ id: "owner-1", role: "owner", firstName: "Olivier", lastName: "Proprio" });
const subMember = makeMember({ id: "sub-1", role: "sub_member", firstName: "Sam", lastName: "Famille", label: "Neveu" });

const renderDetail = (rental: Rental, props: Partial<Parameters<typeof RentalDetail>[0]> = {}) => {
  const handlers = {
    onEdit: vi.fn(),
    onDelete: vi.fn(),
    onStatusChange: vi.fn<(rentalId: string, status: RentalStatus) => Promise<void>>().mockResolvedValue(undefined),
    onTogglePayment: vi.fn(),
  };
  render(<RentalDetail rental={rental} owner={owner} subMember={subMember} {...handlers} {...props} />);
  return handlers;
};

describe("RentalDetail", () => {
  it("affiche le propriétaire, le membre, la durée et le tarif", () => {
    renderDetail(makeRental({ subMemberId: "sub-1", guestCount: 3, price: 105 }));
    expect(screen.getByText("Olivier Proprio")).toBeTruthy();
    expect(screen.getByText("Sam Famille — Neveu")).toBeTruthy();
    expect(screen.getByText("7 nuits")).toBeTruthy();
    expect(screen.getByText("3 personnes")).toBeTruthy();
    expect(screen.getByText("105.00 €")).toBeTruthy();
  });

  it("validateur : change le statut depuis la fiche, sans proposer « Terminé »", async () => {
    let finish: () => void = () => undefined;
    const handlers = renderDetail(makeRental({ status: "pending" }), { canEditStatus: true });
    handlers.onStatusChange.mockImplementation(() => new Promise<void>((resolve) => (finish = resolve)));
    const select = screen.getByRole("combobox");

    expect(
      within(select)
        .getAllByRole("option")
        .map((option) => option.textContent)
    ).toEqual([RENTAL_STATUS_LABEL_MAP.pending, RENTAL_STATUS_LABEL_MAP.confirmed, RENTAL_STATUS_LABEL_MAP.rejected]);

    fireEvent.change(select, { target: { value: "confirmed" } });
    expect(handlers.onStatusChange).toHaveBeenCalledWith("rental-1", "confirmed");
    // Pendant l'enregistrement, le choix est bloqué (pas de double changement).
    expect(select).toHaveProperty("disabled", true);

    await act(async () => finish());
    expect(select).toHaveProperty("disabled", false);
  });

  it("sans droit de validation, ou pour une location terminée, le statut n'est qu'affiché", () => {
    renderDetail(makeRental({ status: "confirmed" }));
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByText(RENTAL_STATUS_LABEL_MAP.confirmed)).toBeTruthy();
  });

  it("location terminée : pas de changement de statut, même pour un validateur", () => {
    renderDetail(makeRental({ status: "completed" }), { canEditStatus: true });
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("« Marquer comme payé » seulement pour une location terminée (DATA-01)", () => {
    const { onTogglePayment } = renderDetail(makeRental({ status: "completed" }), { canTogglePayment: true });
    fireEvent.click(screen.getByRole("button", { name: "Marquer comme payé" }));
    expect(onTogglePayment).toHaveBeenCalledTimes(1);
  });

  it("pas de bouton de paiement pour une location confirmée non payée", () => {
    renderDetail(makeRental({ status: "confirmed" }), { canTogglePayment: true });
    expect(screen.queryByRole("button", { name: "Marquer comme payé" })).toBeNull();
    expect(screen.getByText("💳 Non payé")).toBeTruthy();
  });

  it("une location payée peut toujours être corrigée (annuler le paiement)", () => {
    renderDetail(makeRental({ status: "confirmed", isPaid: true }), { canTogglePayment: true });
    expect(screen.getByRole("button", { name: "Annuler le paiement" })).toBeTruthy();
    expect(screen.getByText("✓ Payé")).toBeTruthy();
  });

  it("infos post-location : dates réelles différentes, électricité par nuit et total final", () => {
    renderDetail(
      makeRental({
        status: "completed",
        actualStartDate: "2026-07-06T08:00:00.000Z",
        actualEndDate: "2026-07-12T08:00:00.000Z",
        electricityCost: 12,
        totalPrice: 47,
      })
    );
    expect(screen.getByText(/Les dates réelles diffèrent des dates prévues/)).toBeTruthy();
    // 6 nuits réelles
    expect(screen.getByText("12.00 € (2.00 €/nuit)")).toBeTruthy();
    expect(screen.getByText("47.00 €")).toBeTruthy();
  });

  it("Modifier et Supprimer selon les droits", () => {
    const handlers = renderDetail(makeRental(), { canEdit: true, canDelete: true });
    fireEvent.click(screen.getByRole("button", { name: /Modifier/ }));
    fireEvent.click(screen.getByRole("button", { name: /Supprimer/ }));
    expect(handlers.onEdit).toHaveBeenCalledTimes(1);
    expect(handlers.onDelete).toHaveBeenCalledTimes(1);
  });

  it("sans droits, ni Modifier ni Supprimer", () => {
    renderDetail(makeRental());
    expect(screen.queryByRole("button", { name: /Modifier/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Supprimer/ })).toBeNull();
  });
});
