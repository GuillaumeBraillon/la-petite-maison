import { describe, expect, it } from "vitest";
import type { FinancialCategory } from "../types";
import { findFinancialCategoryByCode, isProtectedFinancialCategory } from "./financialCategories";

const category = (overrides: Partial<FinancialCategory>): FinancialCategory => ({
  id: "cat",
  type: "income",
  name: "Catégorie",
  isSystem: true,
  isActive: true,
  createdAt: "2026-12-10T00:00:00.000Z",
  updatedAt: "2026-12-10T00:00:00.000Z",
  ...overrides,
});

describe("catégories à code (ROADMAP FIN-01)", () => {
  const rentals = category({ id: "rentals", name: "Séjours", code: "rentals" });
  const contributions = category({ id: "contrib", name: "Versements des propriétaires", code: "owner_contributions" });
  const other = category({ id: "other", name: "Locations" });

  it("se retrouvent par leur code, pas par leur nom", () => {
    expect(findFinancialCategoryByCode([other, rentals, contributions], "rentals")?.id).toBe("rentals");
    expect(findFinancialCategoryByCode([other], "rentals")).toBeUndefined();
  });

  it("seules les catégories à code sont protégées", () => {
    expect(isProtectedFinancialCategory(rentals)).toBe(true);
    expect(isProtectedFinancialCategory(contributions)).toBe(true);
    expect(isProtectedFinancialCategory(other)).toBe(false);
  });
});
