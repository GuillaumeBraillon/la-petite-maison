import { Pencil, Trash2 } from "lucide-react";
import type { RentalTableRowProps } from "../../componentProps";
import { Avatar } from "../ui/Avatar";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { RENTAL_STATUS_BADGE_VARIANT_MAP, getRentalStatusLabel } from "../../services/rentalStatus";
import { formatDateShort, getActualDateDiffCompactLabel, getDurationDays, getRentalAmountDue, hasActualDatesChanged } from "../../utils/rentalUtils";
import { clickOnEnterOrSpace } from "../../utils/keyboardActivation";

/** Ligne du tableau des locations (ROADMAP UX-02) : mêmes informations et actions que `RentalCard`, en compact. */
export const RentalTableRow = ({
  rental,
  owner,
  subMember,
  canEdit,
  canDelete,
  canTogglePayment,
  onClick,
  onEdit,
  onDelete,
  onTogglePayment,
}: RentalTableRowProps) => {
  const isCompleted = rental.status === "completed";
  const datesChanged = isCompleted && Boolean(rental.actualStartDate || rental.actualEndDate) && hasActualDatesChanged(rental);
  const start = datesChanged ? (rental.actualStartDate ?? rental.startDate) : rental.startDate;
  const end = datesChanged ? (rental.actualEndDate ?? rental.endDate) : rental.endDate;
  const nights = getDurationDays(start, end);
  const tenantName = subMember ? subMember.label : owner ? `${owner.firstName} ${owner.lastName}` : "—";

  return (
    <tr
      onClick={onClick ? () => onClick(rental) : undefined}
      onKeyDown={onClick ? clickOnEnterOrSpace : undefined}
      tabIndex={onClick ? 0 : undefined}
      className={["border-t border-gray-100 align-top", onClick ? "cursor-pointer hover:bg-gray-50 focus:outline-none focus-visible:bg-primary-50" : ""].join(
        " "
      )}
    >
      <td className="px-3 py-2">
        <div className="flex items-center gap-2">
          <Avatar owner={owner} subMember={subMember} size="sm" fallbackInitialSource="firstName" />
          <div className="min-w-0">
            <p className="font-medium text-gray-900 whitespace-nowrap">{tenantName}</p>
            {subMember && owner && (
              <p className="text-xs text-gray-500 whitespace-nowrap">
                {owner.firstName} {owner.lastName}
              </p>
            )}
          </div>
        </div>
      </td>
      <td className="px-3 py-2 whitespace-nowrap text-gray-700">
        <span className={datesChanged ? "line-through opacity-50" : ""}>
          {formatDateShort(rental.startDate)} → {formatDateShort(rental.endDate)}
        </span>
        {datesChanged && (
          <p className="text-xs text-amber-600">
            {formatDateShort(start)} → {formatDateShort(end)} (réel) {getActualDateDiffCompactLabel(rental)}
          </p>
        )}
      </td>
      <td className="px-3 py-2 text-right text-gray-700">{nights}</td>
      <td className="px-3 py-2 text-right text-gray-700">{rental.guestCount}</td>
      <td className="px-3 py-2">
        <Badge variant={RENTAL_STATUS_BADGE_VARIANT_MAP[rental.status]}>{getRentalStatusLabel(rental.status)}</Badge>
      </td>
      <td className="px-3 py-2 text-right whitespace-nowrap">
        <p className="font-medium text-gray-900">{getRentalAmountDue(rental).toFixed(2)} €</p>
        {/* Détail comme sur la carte : tarif de location et électricité (après le séjour) */}
        <p className="text-xs text-gray-500">Location {rental.price.toFixed(2)} €</p>
        {isCompleted && (
          <p className="text-xs text-gray-500">
            Élec. {rental.electricityCost != null ? `${rental.electricityCost.toFixed(2)} € (${(rental.electricityCost / nights).toFixed(2)} €/j)` : "—"}
          </p>
        )}
      </td>
      <td className="px-3 py-2 whitespace-nowrap">
        {!isCompleted ? (
          <span className="text-gray-400">—</span>
        ) : canTogglePayment ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePayment?.(rental);
            }}
            className={[
              "px-1.5 py-0.5 rounded text-xs font-medium transition-colors",
              rental.isPaid ? "bg-green-100 text-green-700 hover:bg-green-200" : "bg-amber-100 text-amber-700 hover:bg-amber-200",
            ].join(" ")}
          >
            {rental.isPaid ? "✓ Payé" : "Marquer comme payé"}
          </button>
        ) : (
          <span
            className={["px-1.5 py-0.5 rounded text-xs font-medium", rental.isPaid ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"].join(" ")}
          >
            {rental.isPaid ? "✓ Payé" : "Non payé"}
          </span>
        )}
      </td>
      <td className="px-3 py-2 min-w-[12rem] max-w-xs">
        {rental.notes ? (
          <p className="text-xs italic text-gray-600 whitespace-pre-line line-clamp-3">{rental.notes}</p>
        ) : (
          <span className="text-gray-400">—</span>
        )}
      </td>
      <td className="px-3 py-2">
        <div className="flex justify-end gap-1">
          {onEdit && canEdit && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Modifier la location de ${tenantName}`}
              onClick={(e) => {
                e.stopPropagation();
                onEdit(rental);
              }}
            >
              <Pencil size={13} />
            </Button>
          )}
          {onDelete && canDelete && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Supprimer la location de ${tenantName}`}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(rental);
              }}
            >
              <Trash2 size={13} className="text-red-500" />
            </Button>
          )}
        </div>
      </td>
    </tr>
  );
};
