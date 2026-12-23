// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makeMember, makeTransaction } from "../../test/factories";
import type { FinancialCategory, FinancialTransaction } from "../../types";
import { FinancialTransactionModal } from "./FinancialTransactionModal";

const TIMESTAMP = "2026-01-01T00:00:00.000Z";
const makeCategory = (id: string, name: string, isActive: boolean): FinancialCategory => ({
  id,
  name,
  isActive,
  type: "expense",
  isSystem: false,
  createdAt: TIMESTAMP,
  updatedAt: TIMESTAMP,
});

const categories = [makeCategory("active", "Travaux", true), makeCategory("old", "Ancienne", false)];
const owners = [makeMember({ id: "owner-1", role: "owner", label: "Olivier" }), makeMember({ id: "owner-2", role: "owner", label: "Odile", isAllowed: false })];

const renderModal = (transaction?: FinancialTransaction) => {
  const onSubmit = vi.fn(async () => undefined);
  render(
    <FinancialTransactionModal
      isOpen
      transaction={transaction}
      defaultDate="2026-12-23"
      owners={owners}
      categories={categories}
      saving={false}
      onClose={vi.fn()}
      onSubmit={onSubmit}
    />
  );
  return onSubmit;
};

describe("FinancialTransactionModal (AUDIT I3, I4)", () => {
  it("garde la catégorie désactivée et le propriétaire révoqué d'un mouvement existant", async () => {
    const onSubmit = renderModal(makeTransaction({ type: "expense", categoryId: "old", ownerId: "owner-2" }));

    expect(screen.getByRole("option", { name: "Ancienne (désactivée)" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "Odile (accès retiré)" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ categoryId: "old", ownerId: "owner-2" })));
  });

  it("ne les propose pas pour un nouveau mouvement", () => {
    renderModal();
    expect(screen.queryByRole("option", { name: /Ancienne/ })).toBeNull();
    expect(screen.queryByRole("option", { name: /Odile/ })).toBeNull();
    expect(screen.getByLabelText(/Catégorie/)).toHaveProperty("value", "active");
  });
});
