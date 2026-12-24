import { describe, expect, it } from "vitest";
import { makeTransaction } from "../test/factories";
import { getAvailableYears, getPeriodLabel, matchesTransactionFilters, shiftPeriod } from "./financialPeriod";
import { getParisTodayString } from "./parisDate";

describe("période de la page Finances (ROADMAP FE-06)", () => {
  it("applique les filtres type, catégorie et propriétaire", () => {
    const transaction = makeTransaction({ type: "expense", categoryId: "cat-1", ownerId: "owner-1" });
    expect(matchesTransactionFilters(transaction, { type: "all", categoryId: "all", ownerId: "all" })).toBe(true);
    expect(matchesTransactionFilters(transaction, { type: "income", categoryId: "all", ownerId: "all" })).toBe(false);
    expect(matchesTransactionFilters(transaction, { type: "expense", categoryId: "cat-1", ownerId: "owner-2" })).toBe(false);
  });

  it("donne le libellé de la période", () => {
    expect(getPeriodLabel(2026, 3, "year")).toBe("Année 2026");
    expect(getPeriodLabel(2026, 3, "month")).toBe("Mars 2026");
  });

  it("passe d'une période à l'autre, y compris d'une année sur l'autre", () => {
    expect(shiftPeriod(2026, 1, "month", -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftPeriod(2026, 12, "month", 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftPeriod(2026, 5, "year", 1)).toEqual({ year: 2027, month: 5 });
  });

  it("propose les années utiles", () => {
    expect(getAvailableYears([], 2026, 2026)).toEqual([2025, 2026, 2027, 2028]);
    expect(getAvailableYears(["2022-06-01"], 2026, 2026)).toEqual([2022, 2023, 2024, 2025, 2026, 2027, 2028]);
  });

  it("donne le jour à Paris", () => {
    expect(getParisTodayString(new Date("2026-07-31T22:30:00Z"))).toBe("2026-08-01");
  });
});
