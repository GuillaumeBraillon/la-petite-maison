import { useMemo } from "react";
import type { FinancialCategory, FinancialTransaction, Member, Rental } from "../../types";
import { buildTransactionListItems } from "../../utils/financialTransactionList";
import { FinancialTransactionCreateRow, type FinancialTransactionCreateRowConfig } from "./FinancialTransactionCreateRow";
import { RentalPaymentCard, TransactionCard } from "./FinancialTransactionCard";
import { RentalPaymentTableRow, TransactionTableRow } from "./FinancialTransactionTableRow";

interface FinancialTransactionListProps {
  transactions: FinancialTransaction[];
  categories: FinancialCategory[];
  rentals: Rental[];
  members: Member[];
  canManage: boolean;
  onEdit: (transaction: FinancialTransaction) => void;
  onArchive: (transaction: FinancialTransaction) => void;
  onOpenRental?: (rentalId: string) => void;
  createRow?: FinancialTransactionCreateRowConfig;
}

/** Liste des mouvements : tableau sur écran large, cartes sur mobile (ROADMAP FE-06). */
export const FinancialTransactionList = ({
  transactions,
  categories,
  rentals,
  members,
  canManage,
  onEdit,
  onArchive,
  onOpenRental,
  createRow,
}: FinancialTransactionListProps) => {
  const items = useMemo(() => buildTransactionListItems(transactions, { categories, rentals, members }), [transactions, categories, rentals, members]);
  const showActions = canManage || onOpenRental !== undefined;
  const columnCount = showActions ? 5 : 4;

  return (
    <div className="space-y-3">
      <div className="hidden overflow-x-auto rounded-xl border border-gray-200 bg-white sm:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th scope="col" className="px-4 py-3">
                Date
              </th>
              <th scope="col" className="px-4 py-3">
                Type et catégorie
              </th>
              <th scope="col" className="px-4 py-3">
                Description
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Montant
              </th>
              {showActions && (
                <th scope="col" className="px-4 py-3 text-right">
                  Actions
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {createRow && canManage && <FinancialTransactionCreateRow config={createRow} columnCount={columnCount} />}
            {items.map((item) =>
              item.kind === "rental" ? (
                <RentalPaymentTableRow key={item.key} item={item} showActions={showActions} onOpenRental={onOpenRental} />
              ) : (
                <TransactionTableRow key={item.key} item={item} showActions={showActions} canManage={canManage} onEdit={onEdit} onArchive={onArchive} />
              )
            )}
          </tbody>
        </table>
      </div>

      {items.map((item) =>
        item.kind === "rental" ? (
          <RentalPaymentCard key={`mobile-${item.key}`} item={item} onOpenRental={onOpenRental} />
        ) : (
          <TransactionCard key={`mobile-${item.key}`} item={item} canManage={canManage} onEdit={onEdit} onArchive={onArchive} />
        )
      )}
    </div>
  );
};
