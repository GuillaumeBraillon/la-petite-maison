// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { FinancialCategory } from "../../types";
import { makeMember } from "../../test/factories";
import { FinancialTransactionCreateRow, type FinancialTransactionCreateRowConfig } from "./FinancialTransactionCreateRow";

const categories: FinancialCategory[] = [
  { id: "garden", type: "expense", name: "Jardin", isSystem: false, isActive: true, createdAt: "", updatedAt: "" },
  { id: "other-income", type: "income", name: "Autres revenus", isSystem: true, isActive: true, createdAt: "", updatedAt: "" },
];
const owner = makeMember({ id: "owner-1", role: "owner", label: "Marie" });

const renderRow = (overrides: Partial<FinancialTransactionCreateRowConfig> = {}) => {
  const config: FinancialTransactionCreateRowConfig = {
    categories,
    owners: [owner],
    defaultDate: "2026-12-10",
    saving: false,
    onTypeChange: vi.fn(),
    onSubmit: vi.fn(async () => true),
    ...overrides,
  };
  render(
    <table>
      <tbody>
        <FinancialTransactionCreateRow config={config} columnCount={5} />
      </tbody>
    </table>
  );
  return config;
};

describe("FinancialTransactionCreateRow (ROADMAP OPS-01)", () => {
  it("refuse un montant que le navigateur accepte mais pas l'app (notation 1e2)", async () => {
    const config = renderRow();
    await userEvent.type(screen.getByLabelText("Montant du nouveau mouvement"), "1e2");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(screen.getByRole("alert").textContent).toContain("deux décimales");
    expect(config.onSubmit).not.toHaveBeenCalled();
  });

  it("laisse le navigateur bloquer plus de deux décimales", async () => {
    const config = renderRow();
    await userEvent.type(screen.getByLabelText("Montant du nouveau mouvement"), "12.345");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect((screen.getByLabelText("Montant du nouveau mouvement") as HTMLInputElement).validity.stepMismatch).toBe(true);
    expect(config.onSubmit).not.toHaveBeenCalled();
  });

  it("envoie le mouvement saisi puis vide le montant et la description", async () => {
    const config = renderRow();
    await userEvent.type(screen.getByLabelText("Montant du nouveau mouvement"), "42.50");
    await userEvent.type(screen.getByLabelText("Description du nouveau mouvement (facultative)"), "Tondeuse");
    await userEvent.selectOptions(screen.getByLabelText("Propriétaire concerné (facultatif)"), "owner-1");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(config.onSubmit).toHaveBeenCalledWith({
      type: "expense",
      amount: 42.5,
      transactionDate: "2026-12-10",
      categoryId: "garden",
      description: "Tondeuse",
      ownerId: "owner-1",
    });
    expect((screen.getByLabelText("Montant du nouveau mouvement") as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("Description du nouveau mouvement (facultative)") as HTMLInputElement).value).toBe("");
  });

  it("propose les catégories du type choisi et prévient la liste du changement de type", async () => {
    const config = renderRow();
    await userEvent.selectOptions(screen.getByLabelText("Type du nouveau mouvement"), "income");

    expect(config.onTypeChange).toHaveBeenCalledWith("income");
    expect((screen.getByLabelText("Catégorie du nouveau mouvement") as HTMLSelectElement).value).toBe("other-income");
  });
});
