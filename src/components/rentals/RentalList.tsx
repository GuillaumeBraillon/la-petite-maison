import { CalendarX } from "lucide-react";
import type { RentalListProps } from "../../componentProps";
import { getRentalActionPermissions } from "../../services/permissions";
import { RentalCard } from "./RentalCard";
import { RentalTableRow } from "./RentalTableRow";

// ------------------------------------------------------------
// Empty state
// ------------------------------------------------------------

const EmptyState = () => (
  <div className="flex flex-col items-center justify-center py-16 text-center">
    <div className="w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center mb-4">
      <CalendarX size={24} className="text-gray-400" />
    </div>
    <p className="text-sm font-medium text-gray-500">Aucune location pour le moment</p>
    <p className="text-xs text-gray-400 mt-1">Ajoutez une première location pour commencer.</p>
  </div>
);

// ------------------------------------------------------------
// Component
// ------------------------------------------------------------

export const RentalList = ({ rentals, members, currentMember, viewMode = "cards", onClick, onEdit, onDelete, onTogglePayment }: RentalListProps) => {
  if (rentals.length === 0) return <EmptyState />;

  const memberIndex = new Map(members.map((m) => [m.id, m]));

  // ROADMAP UX-02 : tableau compact, plus lisible quand il y a beaucoup de locations.
  if (viewMode === "table") {
    return (
      // `relative` : le texte caché de l'en-tête « Actions » (sr-only, en position absolue) reste dans la zone
      // qui défile. Sinon il se place hors de l'écran, élargit la page sur mobile et décale les fenêtres.
      <div className="relative overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-500">
            <tr>
              <th scope="col" className="px-3 py-2">
                Locataire
              </th>
              <th scope="col" className="px-3 py-2">
                Dates
              </th>
              <th scope="col" className="px-3 py-2 text-right">
                Nuits
              </th>
              <th scope="col" className="px-3 py-2 text-right">
                Pers.
              </th>
              <th scope="col" className="px-3 py-2">
                Statut
              </th>
              <th scope="col" className="px-3 py-2 text-right">
                Montant
              </th>
              <th scope="col" className="px-3 py-2">
                Paiement
              </th>
              <th scope="col" className="px-3 py-2">
                Notes
              </th>
              <th scope="col" className="px-3 py-2">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rentals.map((rental) => {
              const actions = getRentalActionPermissions(currentMember ?? null, rental);
              return (
                <RentalTableRow
                  key={rental.id}
                  rental={rental}
                  owner={memberIndex.get(rental.ownerId)}
                  subMember={rental.subMemberId ? memberIndex.get(rental.subMemberId) : undefined}
                  canEdit={actions.canEdit}
                  canDelete={actions.canDelete}
                  canTogglePayment={actions.canTogglePayment}
                  onClick={onClick}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onTogglePayment={onTogglePayment}
                />
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {rentals.map((rental) => {
        const actions = getRentalActionPermissions(currentMember ?? null, rental);

        return (
          <RentalCard
            key={rental.id}
            rental={rental}
            owner={memberIndex.get(rental.ownerId)}
            subMember={rental.subMemberId ? memberIndex.get(rental.subMemberId) : undefined}
            canEdit={actions.canEdit}
            canDelete={actions.canDelete}
            canTogglePayment={actions.canTogglePayment}
            onClick={onClick}
            onEdit={onEdit}
            onDelete={onDelete}
            onTogglePayment={onTogglePayment}
          />
        );
      })}
    </div>
  );
};
