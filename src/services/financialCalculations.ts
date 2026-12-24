import type { ExpectedContribution, FinancialTransaction, OwnerContributionSchedule, Rental } from "../types";
import { splitRentalAmount } from "../utils/rentalBudget";
import { getRentalAmountDue } from "../utils/rentalUtils";

const CURRENCY_FORMATTER = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
});

const FREQUENCY_INTERVAL_MONTHS: Record<OwnerContributionSchedule["frequency"], number> = {
  monthly: 1,
  quarterly: 3,
  annual: 12,
};

export interface FinancialMonthSummary {
  month: number;
  incomeCents: number;
  rentalIncomeCents: number; // Locations
  otherIncomeCents: number; // Autres revenus
  /** Versements des propriétaires encaissés dans la période (date de la transaction). */
  contributionIncomeCents: number;
  expenseCents: number;
  balanceCents: number;
  expectedContributionCents: number;
  /** Versements rattachés aux échéances de la période (attendu vs reçu), quelle que soit leur date d'encaissement. */
  receivedContributionCents: number;
  projectedRentalCents: number;
}

export interface FinancialSummary extends Omit<FinancialMonthSummary, "month"> {
  cumulativeBalanceCents: number;
}

export interface ProjectedRental {
  rental: Rental;
  /** Montant qui revient à la période affichée. */
  amountCents: number;
  /** Renseigné si le séjour est à cheval sur deux années (ROADMAP FIN-07). */
  split?: { year: number; nights: number; totalNights: number; totalCents: number };
}

export const toCents = (amount: number): number => Math.round((amount + Number.EPSILON) * 100);

export const fromCents = (amountCents: number): number => amountCents / 100;

export const formatFinancialAmount = (amount: number): string => CURRENCY_FORMATTER.format(amount);

export const formatCents = (amountCents: number): string => formatFinancialAmount(fromCents(amountCents));

const toDateParts = (dateString: string): { year: number; month: number; day: number } | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
  let year: number;
  let month: number;
  let day: number;

  if (match) {
    year = Number(match[1]);
    month = Number(match[2]);
    day = Number(match[3]);
  } else {
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return null;
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Paris",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    year = Number(parts.find((part) => part.type === "year")?.value);
    month = Number(parts.find((part) => part.type === "month")?.value);
    day = Number(parts.find((part) => part.type === "day")?.value);
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));

  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) return null;
  return { year, month, day };
};

const makeDateString = (year: number, month: number, day: number): string => `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

const getDaysInMonth = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate();

// ROADMAP FIN-06 : pas de `slice(0, 10)` ici, qui donnerait le jour UTC. `toDateParts`
// convertit un horodatage à l'heure de Paris (location qui commence le 1er à 0 h 30).
export const isInPeriod = (dateString: string, year: number, month?: number): boolean => {
  const parts = toDateParts(dateString);
  return parts !== null && parts.year === year && (month === undefined || parts.month === month);
};

/**
 * Dernière échéance déjà payée de chaque échéancier (versements annulés exclus), au format `YYYY-MM-DD`.
 * Un échéancier présent dans cette table a un historique : ses champs structurants sont verrouillés
 * et sa date de fin ne peut pas précéder cette échéance (ROADMAP FIN-03).
 */
export const getLatestReceivedDueDates = (transactions: FinancialTransaction[]): Map<string, string> => {
  const latest = new Map<string, string>();
  for (const transaction of transactions) {
    if (transaction.voidedAt || !transaction.contributionScheduleId || !transaction.contributionDueDate) continue;
    const current = latest.get(transaction.contributionScheduleId);
    if (!current || transaction.contributionDueDate > current) latest.set(transaction.contributionScheduleId, transaction.contributionDueDate);
  }
  return latest;
};

export const getExpectedContributions = (
  schedules: OwnerContributionSchedule[],
  transactions: FinancialTransaction[],
  year: number,
  month?: number
): ExpectedContribution[] => {
  const receivedByOccurrence = new Map<string, FinancialTransaction>();

  for (const transaction of transactions) {
    if (transaction.voidedAt || !transaction.contributionScheduleId || !transaction.contributionDueDate) continue;
    receivedByOccurrence.set(`${transaction.contributionScheduleId}:${transaction.contributionDueDate}`, transaction);
  }

  const occurrences: ExpectedContribution[] = [];

  for (const schedule of schedules) {
    if (!schedule.isActive && !schedule.deactivatedAt) continue;
    const start = toDateParts(schedule.startDate);
    const end = toDateParts(schedule.isActive ? schedule.endDate : (schedule.deactivatedAt ?? schedule.endDate));
    if (!start || !end) continue;

    const interval = FREQUENCY_INTERVAL_MONTHS[schedule.frequency];
    const firstMonthIndex = start.year * 12 + start.month - 1;
    const lastMonthIndex = end.year * 12 + end.month - 1;

    for (let monthIndex = firstMonthIndex; monthIndex <= lastMonthIndex; monthIndex += interval) {
      const occurrenceYear = Math.floor(monthIndex / 12);
      const occurrenceMonth = (monthIndex % 12) + 1;
      const dueDay = Math.min(schedule.paymentDay, getDaysInMonth(occurrenceYear, occurrenceMonth));
      const dueDate = makeDateString(occurrenceYear, occurrenceMonth, dueDay);

      if (dueDate < schedule.startDate || dueDate > schedule.endDate) continue;
      if (!schedule.isActive && schedule.deactivatedAt && dueDate > schedule.deactivatedAt) continue;
      if (occurrenceYear !== year || (month !== undefined && occurrenceMonth !== month)) continue;

      occurrences.push({
        scheduleId: schedule.id,
        ownerId: schedule.ownerId,
        dueDate,
        amount: schedule.amount,
        receivedTransaction: receivedByOccurrence.get(`${schedule.id}:${dueDate}`),
      });
    }
  }

  return occurrences.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.ownerId.localeCompare(b.ownerId));
};

export const getProjectedRentals = (rentals: Rental[], year: number, month?: number): ProjectedRental[] =>
  rentals
    .filter((rental) => !rental.isPaid && (rental.status === "confirmed" || rental.status === "completed"))
    .flatMap((rental) => {
      // Même règle que le trigger SQL (ROADMAP DATA-01, FIN-01) : sans total final, tarif + électricité.
      const totalCents = toCents(getRentalAmountDue(rental));
      const shares = splitRentalAmount(rental, totalCents);
      const totalNights = shares.reduce((sum, share) => sum + share.nights, 0);
      return shares
        .filter((share) => isInPeriod(share.date, year, month))
        .map((share) => ({
          rental,
          amountCents: share.amountCents,
          split: shares.length > 1 ? { year: share.year, nights: share.nights, totalNights, totalCents } : undefined,
        }));
    });

export interface RentalBudget {
  /** Part location : total dû moins l'électricité, écarts de tarif compris (même règle que le trigger SQL au paiement). */
  rentCents: number;
  electricityCents: number;
  /** Montants dus, payés ou non : égal à « Locations attendues + reçues » des Finances. */
  totalCents: number;
}

/** Budget des locations confirmées et terminées d'une année de séjour (ROADMAP FIN-07). */
export const calculateRentalBudget = (rentals: Rental[], year: number): RentalBudget => {
  const activeRentals = rentals.filter((rental) => rental.status === "confirmed" || rental.status === "completed");
  const sumForYear = (getAmount: (rental: Rental) => number): number =>
    activeRentals
      .flatMap((rental) => splitRentalAmount(rental, toCents(getAmount(rental))))
      .reduce((sum, share) => sum + (share.year === year ? share.amountCents : 0), 0);

  const totalCents = sumForYear(getRentalAmountDue);
  // Comme le trigger : l'électricité ne dépasse jamais le total dû.
  const electricityCents = sumForYear((rental) => Math.min(getRentalAmountDue(rental), rental.electricityCost ?? 0));
  return { rentCents: totalCents - electricityCents, electricityCents, totalCents };
};

/**
 * Rattache les paiements de location à l'année et au mois du séjour (ROADMAP FIN-07, décision D9),
 * en les découpant si le séjour est à cheval sur deux années. Les autres mouvements, et les
 * paiements d'une location supprimée, gardent leur date. Pour les calculs seulement.
 */
const allocateRentalPayments = (transactions: FinancialTransaction[], rentals: Rental[]): FinancialTransaction[] => {
  const rentalById = new Map(rentals.map((rental) => [rental.id, rental]));
  return transactions.flatMap((transaction) => {
    const rental = transaction.source === "rental" && transaction.rentalId ? rentalById.get(transaction.rentalId) : undefined;
    const shares = rental ? splitRentalAmount(rental, toCents(transaction.amount)) : [];
    if (shares.length === 0) return [transaction];
    return shares.map((share) => ({ ...transaction, transactionDate: share.date, amount: fromCents(share.amountCents) }));
  });
};

const calculateProjectedRentalCents = (rentals: Rental[], year: number, month?: number): number =>
  getProjectedRentals(rentals, year, month).reduce((sum, projected) => sum + projected.amountCents, 0);

const calculatePeriodSummary = (
  transactions: FinancialTransaction[],
  contributions: ExpectedContribution[],
  rentals: Rental[],
  year: number,
  month?: number
): FinancialMonthSummary => {
  const datedTransactions = transactions.filter(
    (transaction) => !transaction.voidedAt && transaction.transactionDate && isInPeriod(transaction.transactionDate, year, month)
  );
  const incomeCents = datedTransactions.reduce((sum, transaction) => sum + (transaction.type === "income" ? toCents(transaction.amount) : 0), 0);
  const rentalIncomeCents = datedTransactions.reduce((sum, t) => sum + (t.type === "income" && t.source === "rental" ? toCents(t.amount) : 0), 0);

  // Revenus saisis à la main qui ne sont pas des versements de propriétaires
  const otherIncomeCents = datedTransactions.reduce(
    (sum, t) => sum + (t.type === "income" && t.source !== "rental" && !t.contributionScheduleId ? toCents(t.amount) : 0),
    0
  );
  // ROADMAP FIN-02 : même date que le solde, pour que Locations + Versements + Autres − Dépenses = Solde.
  const contributionIncomeCents = datedTransactions.reduce(
    (sum, t) => sum + (t.type === "income" && t.source !== "rental" && t.contributionScheduleId ? toCents(t.amount) : 0),
    0
  );
  const expenseCents = datedTransactions.reduce((sum, transaction) => sum + (transaction.type === "expense" ? toCents(transaction.amount) : 0), 0);
  const expectedContributionCents = contributions.reduce((sum, contribution) => sum + toCents(contribution.amount), 0);
  const receivedContributionCents = contributions.reduce(
    (sum, contribution) => sum + (contribution.receivedTransaction ? toCents(contribution.receivedTransaction.amount) : 0),
    0
  );

  return {
    month: month ?? 0,
    incomeCents,
    rentalIncomeCents,
    otherIncomeCents,
    contributionIncomeCents,
    expenseCents,
    balanceCents: incomeCents - expenseCents,
    expectedContributionCents,
    receivedContributionCents,
    projectedRentalCents: calculateProjectedRentalCents(rentals, year, month),
  };
};

export const calculateFinancialSummary = (
  transactions: FinancialTransaction[],
  contributions: ExpectedContribution[],
  rentals: Rental[],
  year: number,
  month?: number
): FinancialSummary => {
  const budgetTransactions = allocateRentalPayments(transactions, rentals);
  const summary = calculatePeriodSummary(budgetTransactions, contributions, rentals, year, month);
  const endDate = month === undefined ? `${year}-12-31` : makeDateString(year, month, getDaysInMonth(year, month));
  const cumulativeBalanceCents = budgetTransactions.reduce((sum, transaction) => {
    if (transaction.voidedAt || !transaction.transactionDate || transaction.transactionDate > endDate) return sum;
    const amountCents = toCents(transaction.amount);
    return sum + (transaction.type === "income" ? amountCents : -amountCents);
  }, 0);

  return {
    incomeCents: summary.incomeCents,
    rentalIncomeCents: summary.rentalIncomeCents,
    otherIncomeCents: summary.otherIncomeCents,
    contributionIncomeCents: summary.contributionIncomeCents,
    expenseCents: summary.expenseCents,
    balanceCents: summary.balanceCents,
    expectedContributionCents: summary.expectedContributionCents,
    receivedContributionCents: summary.receivedContributionCents,
    projectedRentalCents: summary.projectedRentalCents,
    cumulativeBalanceCents,
  };
};

export const calculateYearlyBreakdown = (
  transactions: FinancialTransaction[],
  schedules: OwnerContributionSchedule[],
  rentals: Rental[],
  year: number
): FinancialMonthSummary[] => {
  const budgetTransactions = allocateRentalPayments(transactions, rentals);
  return Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;
    const contributions = getExpectedContributions(schedules, transactions, year, month);
    return calculatePeriodSummary(budgetTransactions, contributions, rentals, year, month);
  });
};
