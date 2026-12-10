import type { FinancialCategory, FinancialCategoryCode } from "../types";

/**
 * Catégories identifiées par un code fixe (ROADMAP FIN-01) : « Locations » reçoit les paiements
 * des locations (trigger SQL) et « Versements des propriétaires » les versements des échéanciers.
 * Elles ne se renomment pas, ne se désactivent pas et ne se suppriment pas (RLS).
 */
export const isProtectedFinancialCategory = (category: Pick<FinancialCategory, "code">): boolean => category.code !== undefined;

export const findFinancialCategoryByCode = (categories: FinancialCategory[], code: FinancialCategoryCode): FinancialCategory | undefined =>
  categories.find((category) => category.code === code);
