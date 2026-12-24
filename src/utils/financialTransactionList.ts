// ============================================================
// financialTransactionList.ts — Lignes de la liste des mouvements (ROADMAP FE-06)
// ============================================================
// Les vues ordinateur (tableau) et mobile (cartes) affichent les mêmes informations :
// elles sont préparées ici une seule fois.

import type {
  FinancialCategory,
  FinancialTransaction,
  FinancialTransactionListItemView,
  FinancialTransactionView,
  Member,
  Rental,
  RentalPaymentGroupView,
} from "../types";
import { formatCents, toCents } from "../services/financialCalculations";
import { formatDateShort, getRentalTenantNames } from "./rentalUtils";
import { toParisDateString } from "./parisDate";
import { splitRentalAmount } from "./rentalBudget";

/** Date seule ou horodatage (`voidedAt`), ramené au jour à Paris (ROADMAP FIN-06). */
export const formatTransactionDate = (value: string | null): string => {
  const date = value ? toParisDateString(value) : null;
  return date ? new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" }) : "Date à vérifier";
};

const getRentalDetails = (rental: Rental | undefined, members: Member[]): string | undefined => {
  if (!rental) return undefined;
  const { tenantName, ownerName } = getRentalTenantNames(rental, members);
  const start = formatDateShort(rental.startDate);
  const who = ownerName ? `${tenantName} (propriétaire : ${ownerName})` : (tenantName ?? "un propriétaire");
  return `Location de ${who} — ${start}`;
};

const getOwnerLabel = (ownerId: string | undefined, members: Member[]): string | undefined => {
  if (!ownerId) return undefined;
  const owner = members.find((member) => member.id === ownerId);
  if (!owner) return undefined;
  return owner.label || `${owner.firstName} ${owner.lastName}`.trim();
};

const getRentalNote = (rental: Rental | undefined): string => rental?.notes?.trim() || "Aucune note renseignée pour cette location.";

const hasRentalPriceAdjustment = (transaction: FinancialTransaction | undefined, rental: Rental | undefined): boolean =>
  transaction !== undefined && rental !== undefined && transaction.amount > 0 && Math.round(transaction.amount * 100) !== Math.round(rental.price * 100);

const getCategoryName = (transaction: FinancialTransaction, categories: Map<string, FinancialCategory>): string => {
  if (transaction.rentalComponent === "electricity") return "Électricité";
  return categories.get(transaction.categoryId)?.name ?? "Catégorie indisponible";
};

const getVoidedLabel = (transaction: FinancialTransaction): string | undefined =>
  transaction.voidedAt ? `Retiré le ${formatTransactionDate(transaction.voidedAt)}` : undefined;

/**
 * Budget d'un paiement de location quand il ne se devine pas à la date affichée (ROADMAP FIN-07) :
 * séjour à cheval sur deux années, ou payé une autre année que celle du séjour.
 */
const getBudgetNote = (transactions: FinancialTransaction[], rental: Rental | undefined): string | undefined => {
  if (!rental) return undefined;
  const centsByYear = new Map<number, number>();
  // Part par part (location, électricité), comme dans les totaux de la page.
  for (const transaction of transactions) {
    for (const share of splitRentalAmount(rental, toCents(transaction.amount))) {
      centsByYear.set(share.year, (centsByYear.get(share.year) ?? 0) + share.amountCents);
    }
  }
  const years = [...centsByYear];
  if (years.length > 1) return `Réparti selon les nuits : ${years.map(([year, cents]) => `${formatCents(cents)} sur ${year}`).join(", ")}.`;
  const paymentYear = transactions[0].transactionDate?.slice(0, 4);
  return years.length === 1 && paymentYear && paymentYear !== String(years[0][0]) ? `Compté sur ${years[0][0]}, année du séjour.` : undefined;
};

/**
 * Regroupe les mouvements créés par le paiement d'une location (part location + électricité,
 * même jour, même état) ; les autres mouvements restent seuls. L'ordre d'origine est gardé.
 */
export const groupTransactions = (
  transactions: FinancialTransaction[]
): Array<
  { kind: "single"; key: string; transaction: FinancialTransaction } | { kind: "rental"; key: string; rentalId: string; transactions: FinancialTransaction[] }
> => {
  const items: ReturnType<typeof groupTransactions> = [];
  const rentalGroups = new Map<string, number>();

  for (const transaction of transactions) {
    if (transaction.source !== "rental" || !transaction.rentalId) {
      items.push({ kind: "single", key: transaction.id, transaction });
      continue;
    }

    const key = [transaction.rentalId, transaction.transactionDate ?? "undated", transaction.voidedAt ?? "active"].join(":");
    const existingIndex = rentalGroups.get(key);

    if (existingIndex !== undefined) {
      const existingItem = items[existingIndex];
      if (existingItem.kind === "rental") existingItem.transactions.push(transaction);
      continue;
    }

    rentalGroups.set(key, items.length);
    items.push({ kind: "rental", key, rentalId: transaction.rentalId, transactions: [transaction] });
  }

  return items;
};

interface ListContext {
  categories: FinancialCategory[];
  rentals: Rental[];
  members: Member[];
}

/** Prépare les lignes affichées par la liste des mouvements (tableau et cartes). */
export const buildTransactionListItems = (
  transactions: FinancialTransaction[],
  { categories, rentals, members }: ListContext
): FinancialTransactionListItemView[] => {
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const rentalById = new Map(rentals.map((rental) => [rental.id, rental]));

  return groupTransactions(transactions).map((item): FinancialTransactionListItemView => {
    if (item.kind === "rental") {
      const [firstTransaction] = item.transactions;
      const rental = rentalById.get(item.rentalId);
      const rentTransaction = item.transactions.find((transaction) => transaction.rentalComponent === "rent");
      // La part location d'abord, l'électricité ensuite.
      const components = [...item.transactions]
        .sort((a, b) => (a.rentalComponent === "electricity" ? 1 : 0) - (b.rentalComponent === "electricity" ? 1 : 0))
        .map((transaction) => ({ id: transaction.id, label: `Revenu : ${getCategoryName(transaction, categoryById)}`, amount: transaction.amount }));
      const group: RentalPaymentGroupView = {
        kind: "rental",
        key: item.key,
        rentalId: item.rentalId,
        date: formatTransactionDate(firstTransaction.transactionDate),
        details: (getRentalDetails(rental, members) ?? firstTransaction.description) || "Location",
        components,
        totalCents: item.transactions.reduce((total, transaction) => total + toCents(transaction.amount), 0),
        zeroAmountNote: rentTransaction?.amount === 0 ? getRentalNote(rental) : undefined,
        hasPriceAdjustment: hasRentalPriceAdjustment(rentTransaction, rental),
        budgetNote: firstTransaction.voidedAt ? undefined : getBudgetNote(item.transactions, rental),
        voidedLabel: getVoidedLabel(firstTransaction),
      };
      return group;
    }

    const { transaction } = item;
    const rental = transaction.rentalId ? rentalById.get(transaction.rentalId) : undefined;
    const single: FinancialTransactionView = {
      kind: "single",
      key: item.key,
      transaction,
      date: formatTransactionDate(transaction.transactionDate),
      isIncome: transaction.type === "income",
      categoryName: getCategoryName(transaction, categoryById),
      description: getRentalDetails(rental, members) ?? (transaction.description || "—"),
      ownerLabel: getOwnerLabel(transaction.ownerId, members),
      zeroAmountNote: transaction.source === "rental" && transaction.amount === 0 ? getRentalNote(rental) : undefined,
      voidedLabel: getVoidedLabel(transaction),
      isEditable: transaction.source === "manual" && !transaction.rentalId && !transaction.voidedAt,
    };
    return single;
  });
};
