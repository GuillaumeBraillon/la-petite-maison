// ============================================================
// rentalBudget.ts — Année de budget d'une location (ROADMAP FIN-07, décision D9)
// ============================================================
// Une location compte pour l'année du séjour, pas pour celle du paiement. Un séjour à
// cheval sur deux années est réparti au nombre de nuits : la nuit du 31 décembre compte
// pour l'année qui se termine.

import type { FinancialTransaction, Rental } from "../types";
import { getDurationDays, getEffectiveRentalDates, getParisDayOffset } from "./rentalUtils";
import { toParisDateString } from "./parisDate";

type RentalStay = Pick<Rental, "status" | "startDate" | "endDate" | "actualStartDate" | "actualEndDate">;

export interface RentalBudgetShare {
  year: number;
  /** Jour auquel la part est rattachée (AAAA-MM-JJ) : l'arrivée, puis le 1er janvier des années suivantes. */
  date: string;
  nights: number;
  amountCents: number;
}

/**
 * Répartit un montant entre les années d'un séjour, au prorata des nuits (jours à Paris).
 * Les arrondis sont cumulés : la somme des parts redonne toujours exactement le montant.
 * Retourne une liste vide si les dates sont invalides.
 */
export const splitRentalAmount = (rental: RentalStay, amountCents: number): RentalBudgetShare[] => {
  const { start, end } = getEffectiveRentalDates(rental);
  const arrival = start ? toParisDateString(start) : null;
  const departure = end ? toParisDateString(end) : null;
  if (!arrival || !departure) return [];

  const totalNights = getDurationDays(arrival, departure);
  const shares: RentalBudgetShare[] = [];
  let date = arrival;
  let countedNights = 0;
  let countedCents = 0;

  while (countedNights < totalNights) {
    const year = Number(date.slice(0, 4));
    const nextYearStart = `${year + 1}-01-01`;
    const nights = Math.min(totalNights - countedNights, getParisDayOffset(date, nextYearStart));
    countedNights += nights;
    const cumulativeCents = Math.round((amountCents * countedNights) / totalNights);
    shares.push({ year, date, nights, amountCents: cumulativeCents - countedCents });
    countedCents = cumulativeCents;
    date = nextYearStart;
  }

  return shares;
};

/**
 * Jours auxquels un mouvement compte dans les budgets : ceux du séjour pour le paiement d'une
 * location, sinon la date du mouvement (aussi quand la location a été supprimée).
 */
export const getTransactionBudgetDates = (transaction: FinancialTransaction, rentalById: ReadonlyMap<string, Rental>): string[] => {
  const rental = transaction.source === "rental" && transaction.rentalId ? rentalById.get(transaction.rentalId) : undefined;
  const stayDates = rental ? splitRentalAmount(rental, 0).map((share) => share.date) : [];
  if (stayDates.length > 0) return stayDates;
  return transaction.transactionDate ? [transaction.transactionDate] : [];
};
