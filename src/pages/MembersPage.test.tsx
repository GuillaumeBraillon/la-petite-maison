// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeMember } from "../test/factories";
import { TestAppProviders } from "../test/renderWithProviders";
import type { Member } from "../types";
import { createMember, updateMember } from "../services/apiCrud";
import { notifyEmailMemberAuthorized } from "../services/emailNotifications";
import { MembersPage } from "./MembersPage";

vi.mock("../services/supabaseClient", () => ({ supabase: {} }));
vi.mock("../services/emailNotifications", () => ({ notifyEmailMemberAuthorized: vi.fn() }));
vi.mock("../services/apiCrud", () => ({ createMember: vi.fn(), updateMember: vi.fn(), deleteMember: vi.fn() }));

const admin = makeMember({ id: "admin-1", role: "admin", label: "Y", firstName: "Alice", lastName: "Admin", email: "admin@example.com" });
const owner = makeMember({ id: "owner-1", role: "owner", label: "Z", firstName: "Olivier", lastName: "Proprio", email: "olivier@example.com" });
const pending = makeMember({ id: "sub-1", isAllowed: false, label: "Neveu", firstName: "Sam", lastName: "Famille", email: "sam@example.com" });
const allowed = makeMember({ id: "sub-2", label: "Amie", firstName: "Sofia", lastName: "Amie", email: "sofia@example.com", ownerId: "owner-1" });

const renderPage = (member: Member) => {
  render(
    <TestAppProviders currentMember={admin} members={[admin, member, owner]}>
      <MembersPage />
    </TestAppProviders>
  );
};
// La liste est triée par libellé : le membre testé (« Neveu » ou « Amie ») est le premier.
const openEdit = () => fireEvent.click(screen.getAllByRole("button", { name: "Modifier" })[0]);
const accessCheckbox = () => screen.getByRole("checkbox", { name: /Accès autorisé/ });

describe("MembersPage : autorisation d'un membre (AUDIT I2)", () => {
  beforeEach(() => {
    vi.mocked(createMember).mockReset();
    vi.mocked(updateMember).mockReset();
    vi.mocked(notifyEmailMemberAuthorized).mockReset();
    vi.mocked(updateMember).mockImplementation(async (id, updates) => ({ ...pending, ...updates, id }));
    vi.mocked(createMember).mockImplementation(async (values) => makeMember({ ...values, id: "new" }));
  });

  it("autoriser enregistre aussi le propriétaire, l'email et l'adresse modifiés juste avant", async () => {
    renderPage(pending);
    openEdit();
    fireEvent.change(screen.getByLabelText(/Propriétaire parent/), { target: { value: "owner-1" } });
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: "sam.new@example.com" } });
    fireEvent.change(screen.getByLabelText(/Adresse postale/), { target: { value: "1 rue des Lilas" } });
    fireEvent.click(accessCheckbox());

    await waitFor(() => expect(updateMember).toHaveBeenCalledTimes(1));
    expect(updateMember).toHaveBeenCalledWith(
      "sub-1",
      expect.objectContaining({ isAllowed: true, ownerId: "owner-1", email: "sam.new@example.com", address: "1 rue des Lilas" })
    );
    expect(notifyEmailMemberAuthorized).toHaveBeenCalledWith({
      email: "sam.new@example.com",
      firstName: "Sam",
      lastName: "Famille",
      ownerName: "Olivier Proprio",
    });
  });

  it("autoriser enregistre aussi le rôle et le statut Validateur", async () => {
    renderPage(pending);
    openEdit();
    fireEvent.change(screen.getByLabelText(/^Rôle/, { selector: "form select" }), { target: { value: "owner" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /Peut valider/ }));
    fireEvent.click(accessCheckbox());

    await waitFor(() => expect(updateMember).toHaveBeenCalledWith("sub-1", expect.objectContaining({ isAllowed: true, role: "owner", isEditor: true })));
  });

  it("retirer l'accès enregistre aussi les autres champs, sans email de bienvenue", async () => {
    renderPage(allowed);
    openEdit();
    fireEvent.change(screen.getByLabelText(/^Libellé/), { target: { value: "Cousine" } });
    fireEvent.click(accessCheckbox());

    await waitFor(() => expect(updateMember).toHaveBeenCalledWith("sub-2", expect.objectContaining({ isAllowed: false, label: "Cousine" })));
    expect(notifyEmailMemberAuthorized).not.toHaveBeenCalled();
  });

  it("en cas d'échec, la case garde l'état de la base et aucun email ne part", async () => {
    vi.mocked(updateMember).mockRejectedValue(new Error("Réseau indisponible"));
    renderPage(pending);
    openEdit();
    fireEvent.change(screen.getByLabelText(/Propriétaire parent/), { target: { value: "owner-1" } });
    fireEvent.click(accessCheckbox());

    await waitFor(() => expect(accessCheckbox()).toHaveProperty("disabled", false));
    expect(updateMember).toHaveBeenCalledTimes(1);
    expect(accessCheckbox()).toHaveProperty("checked", false);
    expect(notifyEmailMemberAuthorized).not.toHaveBeenCalled();
  });

  const fillNewMember = async (email: string) => {
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Ajouter/ }));
    await user.type(screen.getByLabelText(/^Libellé/), "Amie");
    await user.type(screen.getByLabelText(/^Prénom/), "Nicole");
    await user.type(screen.getByLabelText(/^Nom/), "Dupont");
    await user.type(screen.getByLabelText(/^Email/), email);
    fireEvent.change(screen.getByLabelText(/Propriétaire parent/), { target: { value: "owner-1" } });
    await user.click(screen.getByRole("button", { name: /Créer et autoriser/ }));
  };

  it("« Créer et autoriser » crée le membre déjà autorisé, en une seule écriture", async () => {
    renderPage(pending);
    await fillNewMember("nicole@example.com");

    await waitFor(() => expect(createMember).toHaveBeenCalledWith(expect.objectContaining({ isAllowed: true, firstName: "Nicole" })));
    expect(updateMember).not.toHaveBeenCalled();
    expect(notifyEmailMemberAuthorized).toHaveBeenCalledTimes(1);
  });

  it("« Créer et autoriser » n'écrase pas un membre déjà autorisé, même avec des majuscules (AUDIT I9)", async () => {
    renderPage(allowed);
    await fillNewMember("Sofia@Example.com");

    expect(createMember).not.toHaveBeenCalled();
    expect(updateMember).not.toHaveBeenCalled();
  });

  it("un membre « Famille & Amis » ne peut pas être autorisé sans propriétaire (AUDIT M11)", async () => {
    renderPage(pending);
    openEdit();
    fireEvent.click(accessCheckbox());

    expect(await screen.findByText(/Choisissez un propriétaire/)).toBeTruthy();
    expect(updateMember).not.toHaveBeenCalled();
  });

  it("le compteur suit la liste filtrée (AUDIT M15)", () => {
    renderPage(allowed);
    expect(screen.getByText("3 membres")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Profil"), { target: { value: "sub_member" } });
    expect(screen.getByText("1 membre sur 3")).toBeTruthy();
  });
});
