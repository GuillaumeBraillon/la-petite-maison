import type { Member } from "../../types";
import type { ProjectedRental } from "../../services/financialCalculations";
import { formatCents } from "../../services/financialCalculations";
import { formatDateShort, getRentalTenantNames } from "../../utils/rentalUtils";
import { Card } from "../ui/Card";

interface ProjectedRentalListProps {
  projectedRentals: ProjectedRental[];
  members: Member[];
}

export const ProjectedRentalList = ({ projectedRentals, members }: ProjectedRentalListProps) => {
  return (
    <Card>
      <h2 className="text-lg font-semibold text-gray-900">Locations à venir</h2>
      <p className="mt-1 text-sm text-gray-600">Ces montants prévus ne sont pas comptés comme de l’argent encaissé.</p>
      {projectedRentals.length === 0 ? (
        <p className="mt-4 rounded-lg bg-gray-50 p-4 text-sm text-gray-600">Aucune location à venir pour cette période.</p>
      ) : (
        <ul className="mt-3 divide-y divide-gray-100">
          {projectedRentals.map(({ rental, amountCents, split }) => {
            // Le membre qui loue d'abord, puis son propriétaire (comme sur les cartes de location).
            const { tenantName, ownerName } = getRentalTenantNames(rental, members);
            return (
              <li key={rental.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium text-gray-900">{tenantName || "Location"}</p>
                  {ownerName && <p className="truncate text-xs text-gray-500">Propriétaire : {ownerName}</p>}
                  <p className="text-sm text-gray-600">
                    {formatDateShort(rental.startDate)} · {rental.status === "completed" ? "Séjour terminé, paiement en attente" : "Séjour confirmé"}
                  </p>
                  {split && (
                    <p className="text-xs text-gray-500">
                      Part {split.year} : {split.nights} {split.nights > 1 ? "nuits" : "nuit"} sur {split.totalNights} (total {formatCents(split.totalCents)})
                    </p>
                  )}
                  {amountCents === 0 && <p className="text-xs text-amber-700">Geste commercial — aucun revenu prévu</p>}
                </div>
                <p className="shrink-0 font-semibold text-amber-800">{formatCents(amountCents)}</p>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
};
