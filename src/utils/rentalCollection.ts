// ============================================================
// rentalCollection.ts — Mise à jour locale de la liste des locations (ROADMAP FE-06)
// ============================================================

import type { Rental } from "../types";

/** Même ordre que `fetchRentals` : date d'arrivée, puis identifiant. */
const compareRentals = (a: Rental, b: Rental): number => {
  const byStart = new Date(a.startDate).getTime() - new Date(b.startDate).getTime();
  if (byStart !== 0) return byStart;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
};

/** Ajoute la location, ou remplace celle qui a le même identifiant, en gardant l'ordre. */
export const upsertRental = (rentals: Rental[], rental: Rental): Rental[] =>
  [...rentals.filter((existing) => existing.id !== rental.id), rental].sort(compareRentals);

export const removeRental = (rentals: Rental[], rentalId: string): Rental[] => rentals.filter((rental) => rental.id !== rentalId);
