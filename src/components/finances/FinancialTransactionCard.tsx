import type { FinancialTransaction, FinancialTransactionView, RentalPaymentGroupView } from "../../types";
import { formatCents, formatFinancialAmount } from "../../services/financialCalculations";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";

interface RentalPaymentCardProps {
  item: RentalPaymentGroupView;
  onOpenRental?: (rentalId: string) => void;
}

/** Paiement d'une location (carte, mobile). */
export const RentalPaymentCard = ({ item, onOpenRental }: RentalPaymentCardProps) => (
  <Card padding="sm" className="sm:hidden">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="font-medium text-gray-900">{item.details}</p>
        <p className="mt-1 text-xs text-gray-500">{item.date}</p>
      </div>
    </div>
    <div className="mt-3 space-y-1 border-y border-gray-100 py-2 text-sm">
      {item.components.map((component) => (
        <div key={component.id} className="flex justify-between gap-3">
          <span>{component.label}</span>
          <span className="whitespace-nowrap">{formatFinancialAmount(component.amount)}</span>
        </div>
      ))}
      <div className="flex justify-between gap-3 border-t border-gray-200 pt-1 font-semibold text-gray-900">
        <span>Total du virement</span>
        <span className="whitespace-nowrap">{formatCents(item.totalCents)}</span>
      </div>
    </div>
    {item.zeroAmountNote && <p className="mt-2 whitespace-pre-wrap break-words text-xs text-amber-700">{item.zeroAmountNote}</p>}
    {item.budgetNote && <p className="mt-2 text-xs text-gray-500">{item.budgetNote}</p>}
    {item.hasPriceAdjustment && <p className="mt-2 text-xs text-gray-500">L’écart avec le tarif prévu est inclus dans la part location.</p>}
    {item.voidedLabel && <p className="mt-2 text-xs text-gray-500">{item.voidedLabel}</p>}
    {onOpenRental && (
      <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => onOpenRental(item.rentalId)}>
        Géré depuis la location
      </Button>
    )}
  </Card>
);

interface TransactionCardProps {
  item: FinancialTransactionView;
  canManage: boolean;
  onEdit: (transaction: FinancialTransaction) => void;
  onArchive: (transaction: FinancialTransaction) => void;
}

const getStatusLabel = (item: FinancialTransactionView): string => {
  if (item.zeroAmountNote) return "Aucun encaissement";
  return item.isIncome ? "Revenu encaissé" : "Dépense";
};

/** Mouvement seul (carte, mobile). */
export const TransactionCard = ({ item, canManage, onEdit, onArchive }: TransactionCardProps) => (
  <Card padding="sm" className="sm:hidden">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="font-medium text-gray-900">{item.categoryName}</p>
        <p className="mt-1 text-xs text-gray-500">{item.date}</p>
      </div>
      <p className={`shrink-0 font-semibold ${item.isIncome ? "text-green-800" : "text-rose-800"}`}>{formatFinancialAmount(item.transaction.amount)}</p>
    </div>
    <p className="mt-2 text-sm text-gray-700">{item.description}</p>
    {item.ownerLabel && <p className="mt-1 text-xs text-gray-500">Propriétaire : {item.ownerLabel}</p>}
    <p className={`mt-1 text-xs font-medium ${item.isIncome ? "text-green-700" : "text-rose-700"}`}>{getStatusLabel(item)}</p>
    {item.zeroAmountNote && <p className="mt-1 whitespace-pre-wrap break-words text-xs text-amber-700">{item.zeroAmountNote}</p>}
    {item.voidedLabel && <p className="mt-1 text-xs text-gray-500">{item.voidedLabel}</p>}
    {canManage && item.isEditable && (
      <div className="mt-3 flex gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={() => onEdit(item.transaction)}>
          Modifier
        </Button>
        <Button type="button" variant="danger" size="sm" onClick={() => onArchive(item.transaction)}>
          Supprimer
        </Button>
      </div>
    )}
  </Card>
);
