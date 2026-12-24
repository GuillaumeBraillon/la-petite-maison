import { describe, expect, it } from "vitest";
import { makeMember, makeRental, makeTransaction } from "../test/factories";
import type { FinancialCategory } from "../types";
import { buildTransactionListItems, groupTransactions } from "./financialTransactionList";

const categories: FinancialCategory[] = [
  { id: "rentals", type: "income", name: "Locations", code: "rentals", isSystem: true, isActive: true, createdAt: "", updatedAt: "" },
  { id: "garden", type: "expense", name: "Jardin", isSystem: false, isActive: true, createdAt: "", updatedAt: "" },
];
const owner = makeMember({ id: "owner-1", role: "owner", label: "Marie", firstName: "Marie", lastName: "Dupont" });
const rental = makeRental({ id: "rental-1", ownerId: "owner-1", price: 300, notes: "  Séjour offert  " });

const electricity = makeTransaction({
  id: "elec",
  source: "rental",
  rentalId: "rental-1",
  rentalComponent: "electricity",
  categoryId: "rentals",
  amount: 20,
  transactionDate: "2026-08-01",
});
const rent = makeTransaction({
  id: "rent",
  source: "rental",
  rentalId: "rental-1",
  rentalComponent: "rent",
  categoryId: "rentals",
  amount: 280,
  transactionDate: "2026-08-01",
});
const manual = makeTransaction({ id: "manual", type: "expense", categoryId: "garden", amount: 42, ownerId: "owner-1", description: "Tondeuse" });

describe("liste des mouvements (ROADMAP FE-06)", () => {
  it("regroupe les parts d'un même paiement de location", () => {
    const groups = groupTransactions([electricity, manual, rent]);
    expect(groups.map((group) => group.kind)).toEqual(["rental", "single"]);
    expect(groups[0].kind === "rental" && groups[0].transactions.map((transaction) => transaction.id)).toEqual(["elec", "rent"]);
  });

  it("sépare un paiement retiré d'un paiement actif", () => {
    const voided = { ...rent, id: "rent-old", voidedAt: "2026-08-02T10:00:00Z" };
    expect(groupTransactions([rent, voided])).toHaveLength(2);
  });

  it("prépare un paiement de location : part location d'abord, total, écart de tarif", () => {
    const [item] = buildTransactionListItems([electricity, rent], { categories, rentals: [rental], members: [owner] });
    if (item.kind !== "rental") throw new Error("paiement attendu");
    expect(item.components.map((component) => component.label)).toEqual(["Revenu : Locations", "Revenu : Électricité"]);
    expect(item.totalCents).toBe(30000);
    expect(item.hasPriceAdjustment).toBe(true);
    expect(item.zeroAmountNote).toBeUndefined();
    expect(item.date).toBe("01 août 2026");
  });

  it("précise le budget d'un séjour à cheval sur deux années, ou payé une autre année (ROADMAP FIN-07)", () => {
    const getNote = (startDate: string, endDate: string) => {
      const [item] = buildTransactionListItems([electricity, rent], { categories, rentals: [{ ...rental, startDate, endDate }], members: [owner] });
      return item.kind === "rental" ? item.budgetNote?.replace(/\s/g, " ") : undefined;
    };
    expect(getNote("2026-12-31T11:00:00Z", "2027-01-03T11:00:00Z")).toBe("Réparti selon les nuits : 100,00 € sur 2026, 200,00 € sur 2027.");
    expect(getNote("2025-12-10T11:00:00Z", "2025-12-12T11:00:00Z")).toBe("Compté sur 2025, année du séjour.");
    expect(getNote("2026-07-10T11:00:00Z", "2026-07-12T11:00:00Z")).toBeUndefined();
  });

  it("affiche la note de la location quand rien n'a été encaissé", () => {
    const [item] = buildTransactionListItems([{ ...rent, amount: 0 }], { categories, rentals: [rental], members: [owner] });
    expect(item.kind === "rental" && item.zeroAmountNote).toBe("Séjour offert");
  });

  it("prépare un mouvement saisi à la main, modifiable tant qu'il n'est pas retiré", () => {
    const [item] = buildTransactionListItems([manual], { categories, rentals: [], members: [owner] });
    if (item.kind !== "single") throw new Error("mouvement attendu");
    expect(item).toMatchObject({ categoryName: "Jardin", description: "Tondeuse", ownerLabel: "Marie", isIncome: false, isEditable: true });

    const [voided] = buildTransactionListItems([{ ...manual, voidedAt: "2026-08-02T23:30:00Z" }], { categories, rentals: [], members: [owner] });
    expect(voided.kind === "single" && voided.isEditable).toBe(false);
    expect(voided.voidedLabel).toBe("Retiré le 03 août 2026");
  });
});
