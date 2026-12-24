import type { FinancialTransaction, FinancialTransactionView, RentalPaymentGroupView } from "../../types";
import { formatCents, formatFinancialAmount } from "../../services/financialCalculations";
import { Button } from "../ui/Button";

interface RentalPaymentTableRowProps {
  item: RentalPaymentGroupView;
  showActions: boolean;
  onOpenRental?: (rentalId: string) => void;
}

/** Paiement d'une location (tableau, écrans larges) : parts et total du virement. */
export const RentalPaymentTableRow = ({ item, showActions, onOpenRental }: RentalPaymentTableRowProps) => (
  <tr className="odd:bg-white even:bg-gray-50">
    <td className="whitespace-nowrap px-4 py-3 text-gray-700">{item.date}</td>
    <td className="px-4 py-3">
      <span className="font-medium text-green-700">Revenu</span>
      <span className="mt-0.5 block text-xs text-gray-500">Virement de location</span>
    </td>
    <td className="px-4 py-3 text-gray-700">
      <span>{item.details}</span>
      {item.zeroAmountNote && <span className="mt-1 block whitespace-pre-wrap break-words text-xs text-amber-700">{item.zeroAmountNote}</span>}
      {item.budgetNote && <span className="mt-1 block text-xs text-gray-500">{item.budgetNote}</span>}
      {item.hasPriceAdjustment && <span className="mt-1 block text-xs text-gray-500">L’écart avec le tarif prévu est inclus dans la part location.</span>}
      {item.voidedLabel && <span className="mt-1 block text-xs text-gray-500">{item.voidedLabel}</span>}
    </td>
    <td className="px-4 py-3 text-right text-green-800">
      <div className="ml-auto w-56 space-y-1">
        {item.components.map((component) => (
          <div key={component.id} className="flex justify-between gap-4">
            <span className="text-left">{component.label}</span>
            <span className="whitespace-nowrap">{formatFinancialAmount(component.amount)}</span>
          </div>
        ))}
        <div className="flex justify-between gap-4 border-t border-gray-200 pt-1 font-semibold">
          <span className="text-left">Total du virement</span>
          <span className="whitespace-nowrap">{formatCents(item.totalCents)}</span>
        </div>
      </div>
    </td>
    {showActions && (
      <td className="whitespace-nowrap px-4 py-3 text-right">
        {onOpenRental ? (
          <Button type="button" variant="ghost" size="xs" onClick={() => onOpenRental(item.rentalId)}>
            Géré depuis la location
          </Button>
        ) : (
          <span className="text-xs text-gray-400">—</span>
        )}
      </td>
    )}
  </tr>
);

interface TransactionTableRowProps {
  item: FinancialTransactionView;
  showActions: boolean;
  canManage: boolean;
  onEdit: (transaction: FinancialTransaction) => void;
  onArchive: (transaction: FinancialTransaction) => void;
}

/** Mouvement seul (tableau, écrans larges). */
export const TransactionTableRow = ({ item, showActions, canManage, onEdit, onArchive }: TransactionTableRowProps) => (
  <tr className="odd:bg-white even:bg-gray-50">
    <td className="whitespace-nowrap px-4 py-3 text-gray-700">{item.date}</td>
    <td className="px-4 py-3">
      <span className={`font-medium ${item.isIncome ? "text-green-700" : "text-rose-700"}`}>{item.isIncome ? "Revenu" : "Dépense"}</span>
      <span className="mt-0.5 block text-xs text-gray-500">{item.categoryName}</span>
    </td>
    <td className="px-4 py-3 text-gray-700">
      <span>{item.description}</span>
      {item.ownerLabel && <span className="mt-0.5 block text-xs text-gray-500">Propriétaire : {item.ownerLabel}</span>}
      {item.zeroAmountNote && <span className="mt-0.5 block whitespace-pre-wrap break-words text-xs text-amber-700">{item.zeroAmountNote}</span>}
      {item.voidedLabel && <span className="mt-0.5 block text-xs text-gray-500">{item.voidedLabel}</span>}
    </td>
    <td className={`whitespace-nowrap px-4 py-3 text-right font-semibold ${item.isIncome ? "text-green-800" : "text-rose-800"}`}>
      {formatFinancialAmount(item.transaction.amount)}
    </td>
    {showActions && (
      <td className="whitespace-nowrap px-4 py-3 text-right">
        {!canManage ? (
          <span className="text-xs text-gray-400">—</span>
        ) : item.isEditable ? (
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="xs" onClick={() => onEdit(item.transaction)}>
              Modifier
            </Button>
            <Button type="button" variant="danger" size="xs" onClick={() => onArchive(item.transaction)}>
              Supprimer
            </Button>
          </div>
        ) : (
          <span className="text-xs text-gray-500">Géré depuis la location</span>
        )}
      </td>
    )}
  </tr>
);
