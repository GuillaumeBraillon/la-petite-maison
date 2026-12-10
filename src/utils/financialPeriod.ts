// ============================================================
// financialPeriod.ts — Période affichée dans la page Finances (ROADMAP FE-06)
// ============================================================

import type { FinancialPeriodMode } from "../components/finances/FinancialPeriodSelector";
import type { FinancialTransaction, FinancialTransactionFilters } from "../types";

export const getDateYear = (date: string): number | null => {
  const match = /^(\d{4})-/.exec(date);
  return match ? Number(match[1]) : null;
};

/** Un mouvement sans date n'appartient à aucune période (ROADMAP FIN-05). */
export const isTransactionInPeriod = (transaction: FinancialTransaction, year: number, month: number, mode: FinancialPeriodMode): boolean => {
  if (!transaction.transactionDate) return false;
  const date = transaction.transactionDate.slice(0, 10);
  return date.startsWith(`${year}-`) && (mode === "year" || date.startsWith(`${year}-${String(month).padStart(2, "0")}-`));
};

export const matchesTransactionFilters = (transaction: FinancialTransaction, filters: FinancialTransactionFilters): boolean =>
  (filters.type === "all" || transaction.type === filters.type) &&
  (filters.categoryId === "all" || transaction.categoryId === filters.categoryId) &&
  (filters.ownerId === "all" || transaction.ownerId === filters.ownerId);

/** « Année 2026 » ou « Décembre 2026 ». */
export const getPeriodLabel = (year: number, month: number, mode: FinancialPeriodMode): string => {
  if (mode === "year") return `Année ${year}`;
  const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, 1)));
  return `${monthName.charAt(0).toUpperCase()}${monthName.slice(1)} ${year}`;
};

/** Période précédente ou suivante : un mois ou une année selon le mode. */
export const shiftPeriod = (year: number, month: number, mode: FinancialPeriodMode, increment: -1 | 1): { year: number; month: number } => {
  if (mode === "year") return { year: year + increment, month };
  const date = new Date(Date.UTC(year, month - 1 + increment, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
};

/**
 * Années proposées dans le sélecteur : au moins de l'an dernier à dans deux ans,
 * élargies à toutes les années présentes dans les données et à l'année affichée.
 */
export const getAvailableYears = (dates: string[], currentYear: number, selectedYear: number): number[] => {
  const dataYears = dates.map(getDateYear).filter((value): value is number => value !== null && Number.isFinite(value));
  const firstYear = Math.min(currentYear - 1, selectedYear, ...dataYears);
  const lastYear = Math.max(currentYear + 2, selectedYear, ...dataYears);
  return Array.from({ length: lastYear - firstYear + 1 }, (_, index) => firstYear + index);
};
