import { AlertTriangle } from "lucide-react";
import type { Member, Rental } from "../../types";
import { getRentalStatusLabel } from "../../services/rentalStatus";
import { formatDate } from "../../utils/rentalUtils";

interface RentalOverlapWarningProps {
  overlappingRentals: Rental[];
  members: Member[];
}

/**
 * Avertit que les dates choisies chevauchent d'autres locations (décision D1 :
 * on prévient sans bloquer, des demandes concurrentes restent possibles).
 */
export const RentalOverlapWarning = ({ overlappingRentals, members }: RentalOverlapWarningProps) => {
  if (overlappingRentals.length === 0) return null;

  const getOwnerName = (ownerId: string): string => {
    const owner = members.find((member) => member.id === ownerId);
    return owner ? `${owner.firstName} ${owner.lastName}`.trim() : "Propriétaire inconnu";
  };

  return (
    <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
      <p className="flex items-center gap-2 font-medium">
        <AlertTriangle size={16} aria-hidden="true" />
        {overlappingRentals.length === 1 ? "Ces dates chevauchent une autre location :" : "Ces dates chevauchent d'autres locations :"}
      </p>
      <ul className="mt-1 ml-6 list-disc">
        {overlappingRentals.map((rental) => (
          <li key={rental.id}>
            {getOwnerName(rental.ownerId)} — du {formatDate(rental.startDate)} au {formatDate(rental.endDate)} (
            {getRentalStatusLabel(rental.status).toLowerCase()})
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-amber-700">Vous pouvez quand même enregistrer : un validateur tranchera.</p>
    </div>
  );
};
