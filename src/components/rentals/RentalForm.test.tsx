// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { makeMember, makeRental } from "../../test/factories";
import type { RentalFormValues } from "../../types";
import { RentalForm } from "./RentalForm";

const admin = makeMember({ id: "admin", role: "admin", firstName: "Alice", lastName: "Admin", email: "admin@example.com" });
const owner = makeMember({ id: "owner-1", role: "owner", firstName: "Olivier", lastName: "Proprio", email: "owner@example.com" });
const otherOwner = makeMember({ id: "owner-2", role: "owner", firstName: "Odile", lastName: "Autre", email: "other@example.com" });
const subMember = makeMember({ id: "sub-1", role: "sub_member", ownerId: "owner-1", firstName: "Sam", lastName: "Famille", email: "sam@example.com" });
const MEMBERS = [admin, owner, otherOwner, subMember];

// Une semaine du dimanche 5 au dimanche 12 juillet 2026, 10 h à Paris (7 nuits).
const JULY_STAY = { startDate: "2026-07-05T08:00:00.000Z", endDate: "2026-07-12T08:00:00.000Z" };

const renderForm = (props: Partial<Parameters<typeof RentalForm>[0]> = {}) => {
  const onSubmit = vi.fn<(values: RentalFormValues) => Promise<void>>().mockResolvedValue(undefined);
  const onCancel = vi.fn();
  const view = render(<RentalForm members={MEMBERS} currentMember={admin} onSubmit={onSubmit} onCancel={onCancel} {...props} />);
  const dateInputs = view.container.querySelectorAll<HTMLInputElement>('input[type="datetime-local"]');
  return { ...view, onSubmit, onCancel, startInput: dateInputs[0], endInput: dateInputs[1] };
};

const submit = () => fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

describe("RentalForm", () => {
  it("demande d'un membre Famille & Amis : propriétaire imposé, statut masqué, envoyée en attente", async () => {
    const { onSubmit } = renderForm({ currentMember: subMember, initialValues: JULY_STAY });

    expect(screen.getByLabelText(/Propriétaire/)).toHaveProperty("value", "owner-1");
    expect(screen.getByLabelText(/Propriétaire/)).toHaveProperty("disabled", true);
    expect(screen.queryByLabelText(/Statut/)).toBeNull();
    expect(screen.getByText(/devra être validée par un administrateur/)).toBeTruthy();

    submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ ownerId: "owner-1", subMemberId: "sub-1", status: "pending", price: 35 });
  });

  it("recalcule le tarif automatique quand le nombre de personnes change", async () => {
    const user = userEvent.setup();
    renderForm({ initialValues: { ...JULY_STAY, ownerId: "owner-1" } });
    const guests = screen.getByLabelText(/Nombre de personnes/);

    await user.clear(guests);
    await user.type(guests, "3");

    // 7 nuits × 3 personnes × 5 €
    expect(screen.getByLabelText(/Tarif location/)).toHaveProperty("value", "105");
  });

  it("garde un tarif saisi à la main, même si le nombre de personnes change", async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm({ initialValues: { ...JULY_STAY, ownerId: "owner-1" } });
    const price = screen.getByLabelText(/Tarif location/);

    await user.clear(price);
    await user.type(price, "50");
    await user.clear(screen.getByLabelText(/Nombre de personnes/));
    await user.type(screen.getByLabelText(/Nombre de personnes/), "4");

    expect(price).toHaveProperty("value", "50");
    expect(screen.getByRole("button", { name: "Réinitialiser" })).toBeTruthy();

    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ price: 50, guestCount: 4 });
  });

  it("refuse une fin avant le début et n'envoie rien", async () => {
    const { onSubmit, endInput } = renderForm({ initialValues: { ...JULY_STAY, ownerId: "owner-1" } });

    fireEvent.change(endInput, { target: { value: "2026-07-01T10:00" } });
    submit();

    expect(await screen.findByText("La date de fin doit être après la date de début.")).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("désactive l'enregistrement tant qu'aucun propriétaire n'est choisi", () => {
    renderForm({ initialValues: JULY_STAY });
    expect(screen.getByRole("button", { name: "Enregistrer" })).toHaveProperty("disabled", true);
  });

  it("location terminée : le total final (tarif + électricité) est envoyé même s'il n'a pas été retouché (DATA-01)", async () => {
    const { onSubmit } = renderForm({
      isEditing: true,
      initialValues: { ...JULY_STAY, ownerId: "owner-1", status: "completed", price: 35, electricityCost: 12.5 },
    });

    submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ status: "completed", totalPrice: 47.5 });
  });

  it("location terminée : l'électricité ajoutée après coup entre dans un total automatique déjà enregistré (AUDIT I1)", async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm({
      isEditing: true,
      initialValues: { ...JULY_STAY, ownerId: "owner-1", status: "completed", price: 35, totalPrice: 35 },
    });

    await user.type(screen.getByLabelText(/Coût/), "20");
    submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ electricityCost: 20, totalPrice: 55 });
  });

  it("location terminée : un total saisi à la main est conservé", async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm({
      isEditing: true,
      initialValues: { ...JULY_STAY, ownerId: "owner-1", status: "completed", price: 35, totalPrice: 30 },
    });

    await user.type(screen.getByLabelText(/Coût/), "20");
    submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ electricityCost: 20, totalPrice: 30 });
  });

  it("clôture : un ancien total qui ne correspond plus au tarif est recalculé (AUDIT I1)", async () => {
    const { onSubmit } = renderForm({
      isEditing: true,
      initialValues: { ...JULY_STAY, ownerId: "owner-1", status: "confirmed", guestCount: 2, price: 70, totalPrice: 35 },
    });

    fireEvent.change(screen.getByLabelText(/Statut/), { target: { value: "completed" } });
    submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ status: "completed", totalPrice: 70 });
  });

  it("location terminée : un propriétaire non validateur ne peut modifier que les notes (D8)", () => {
    const { startInput, endInput } = renderForm({
      currentMember: makeMember({ ...owner, isEditor: false }),
      isEditing: true,
      initialValues: { ...JULY_STAY, ownerId: "owner-1", status: "completed", price: 35 },
    });

    for (const field of [startInput, endInput, screen.getByLabelText(/Nombre de personnes/), screen.getByLabelText(/Coût/)]) {
      expect(field).toHaveProperty("disabled", true);
    }
    expect(screen.getByPlaceholderText("Commentaires…")).toHaveProperty("disabled", false);
    expect(screen.getByText(/seules les notes sont modifiables/)).toBeTruthy();
  });

  it("signale un chevauchement avec une autre location, sans bloquer (D1)", async () => {
    const overlapping = makeRental({
      id: "other",
      ownerId: "owner-2",
      status: "confirmed",
      startDate: "2026-07-10T08:00:00.000Z",
      endDate: "2026-07-15T08:00:00.000Z",
    });
    const { onSubmit } = renderForm({ initialValues: { ...JULY_STAY, ownerId: "owner-1" }, rentals: [overlapping] });

    expect(screen.getByText("Ces dates chevauchent une autre location :")).toBeTruthy();
    expect(screen.getByRole("listitem").textContent).toContain("Odile Autre");

    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it("prévient un propriétaire qu'un déplacement de location confirmée la repasse en attente (D2)", () => {
    const simpleOwner = makeMember({ ...owner, isEditor: false });
    const { startInput } = renderForm({
      currentMember: simpleOwner,
      isEditing: true,
      rentalId: "rental-1",
      initialValues: { ...JULY_STAY, ownerId: "owner-1", status: "confirmed", price: 35 },
    });

    expect(screen.queryByText(/elle repassera/)).toBeNull();
    fireEvent.change(startInput, { target: { value: "2026-07-06T10:00" } });
    expect(screen.getByText(/elle repassera/)).toBeTruthy();
  });

  it("Annuler ne soumet pas le formulaire", () => {
    const { onSubmit, onCancel } = renderForm({ initialValues: { ...JULY_STAY, ownerId: "owner-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("dates : libellés fixes, et une date vidée garde la précédente (AUDIT M7)", () => {
    const { startInput } = renderForm({ initialValues: { ...JULY_STAY, ownerId: "owner-1" } });

    expect(screen.getByLabelText(/^Arrivée/)).toBe(startInput);
    expect(screen.getByLabelText(/^Départ/)).toBeTruthy();
    expect(screen.getByText("Dimanche 5 juillet 2026")).toBeTruthy();

    fireEvent.change(startInput, { target: { value: "" } });
    expect(startInput.value).toBe("2026-07-05T10:00");
  });

  it("n'annonce pas une nouvelle demande quand on modifie une location (AUDIT M8)", () => {
    renderForm({ currentMember: subMember, isEditing: true, rentalId: "rental-1", initialValues: { ...JULY_STAY, ownerId: "owner-1", status: "pending" } });
    expect(screen.queryByText(/Votre demande sera soumise/)).toBeNull();
  });
});
