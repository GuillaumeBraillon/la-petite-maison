import type { FinancialTransaction } from "../../types";
import { formatCents, toCents } from "../../services/financialCalculations";
import { pluralize } from "../../utils/rentalUtils";

interface UndatedTransactionsNoticeProps {
  transactions: FinancialTransaction[];
}

/**
 * Signale les mouvements actifs sans date (paiements de location importés avant le module Finances).
 * Ils ne sont comptés dans aucun mois ni dans le solde (ROADMAP FIN-05). Rien n'est affiché s'il n'y en a pas.
 */
export const UndatedTransactionsNotice = ({ transactions }: UndatedTransactionsNoticeProps) => {
  if (transactions.length === 0) return null;
  const totalCents = transactions.reduce((sum, transaction) => sum + (transaction.type === "income" ? 1 : -1) * toCents(transaction.amount), 0);

  return (
    <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
      <p className="font-medium">
        {transactions.length} {pluralize(transactions.length, "mouvement", "mouvements")} sans date ({formatCents(totalCents)}) :{" "}
        {pluralize(transactions.length, "il n'est compté", "ils ne sont comptés")} dans aucun mois ni dans le solde.
      </p>
      <ul className="mt-2 list-disc space-y-0.5 pl-5">
        {transactions.map((transaction) => (
          <li key={transaction.id}>
            {transaction.description || "Sans description"} · {formatCents(toCents(transaction.amount))}
          </li>
        ))}
      </ul>
    </div>
  );
};
