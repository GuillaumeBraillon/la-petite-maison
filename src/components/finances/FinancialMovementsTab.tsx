import { useMemo } from "react";
import { Plus } from "lucide-react";
import type { FinancialCategory, FinancialTransaction, FinancialTransactionFilters as Filters, Member, Rental } from "../../types";
import { matchesTransactionFilters } from "../../utils/financialPeriod";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { FinancialTransactionFilters } from "./FinancialTransactionFilters";
import { FinancialTransactionList } from "./FinancialTransactionList";
import type { FinancialTransactionFormValues } from "./FinancialTransactionModal";

interface FinancialMovementsTabProps {
  periodLabel: string;
  /** Mouvements actifs de la période, avant filtres. */
  periodTransactions: FinancialTransaction[];
  /** Mouvements retirés, toutes périodes confondues. */
  historicalTransactions: FinancialTransaction[];
  filters: Filters;
  onFiltersChange: (filters: Filters) => void;
  categories: FinancialCategory[];
  /** Catégories proposées à la saisie (sans « Locations »). */
  manualCategories: FinancialCategory[];
  /** Propriétaires autorisés, proposés à la saisie. */
  owners: Member[];
  /** Tous les propriétaires, proposés dans le filtre. */
  filterOwners: Member[];
  rentals: Rental[];
  members: Member[];
  today: string;
  canManage: boolean;
  saving: boolean;
  onCreate: () => void;
  onQuickCreate: (values: FinancialTransactionFormValues) => Promise<boolean>;
  onEdit: (transaction: FinancialTransaction) => void;
  onArchive: (transaction: FinancialTransaction) => void;
  onOpenRental: (rentalId: string) => void;
}

const getEmptyMessage = (periodTransactionCount: number): string =>
  periodTransactionCount === 0 ? "Aucun mouvement financier pour cette période." : "Aucun mouvement ne correspond à ces filtres pour cette période.";

/** Onglet « Mouvements » : liste filtrée de la période, saisie rapide et historique des mouvements retirés. */
export const FinancialMovementsTab = ({
  periodLabel,
  periodTransactions,
  historicalTransactions,
  filters,
  onFiltersChange,
  categories,
  manualCategories,
  owners,
  filterOwners,
  rentals,
  members,
  today,
  canManage,
  saving,
  onCreate,
  onQuickCreate,
  onEdit,
  onArchive,
  onOpenRental,
}: FinancialMovementsTabProps) => {
  const filteredPeriodTransactions = useMemo(
    () => periodTransactions.filter((transaction) => matchesTransactionFilters(transaction, filters)),
    [periodTransactions, filters]
  );
  const filteredHistoricalTransactions = useMemo(
    () => historicalTransactions.filter((transaction) => matchesTransactionFilters(transaction, filters)),
    [historicalTransactions, filters]
  );
  const emptyMessage = getEmptyMessage(periodTransactions.length);

  return (
    <>
      <section className="min-w-0 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Mouvements financiers · {periodLabel}</h2>
            <p className="text-sm text-gray-600">Les paiements de location sont gérés depuis la fiche de location et classés à la date du séjour.</p>
          </div>
          {canManage && (
            <Button type="button" size="lg" onClick={onCreate} className="sm:hidden">
              <Plus size={18} aria-hidden="true" />
              Ajouter un mouvement
            </Button>
          )}
        </div>
        <FinancialTransactionFilters filters={filters} categories={categories} owners={filterOwners} onChange={onFiltersChange} />
        {filteredPeriodTransactions.length > 0 || canManage ? (
          <>
            <FinancialTransactionList
              transactions={filteredPeriodTransactions}
              categories={categories}
              rentals={rentals}
              members={members}
              canManage={canManage}
              onEdit={onEdit}
              onArchive={onArchive}
              onOpenRental={onOpenRental}
              createRow={
                canManage
                  ? {
                      categories: manualCategories,
                      owners,
                      defaultDate: today,
                      defaultType: filters.type === "all" ? undefined : filters.type,
                      saving,
                      onTypeChange: (type) => onFiltersChange({ ...filters, type }),
                      onSubmit: onQuickCreate,
                    }
                  : undefined
              }
            />
            {filteredPeriodTransactions.length === 0 && (
              <Card className="bg-gray-50 sm:hidden">
                <p className="text-sm text-gray-600">{emptyMessage}</p>
              </Card>
            )}
          </>
        ) : (
          <Card className="bg-gray-50">
            <p className="text-sm text-gray-600">{emptyMessage}</p>
          </Card>
        )}
      </section>

      <details className="rounded-xl border border-gray-200 bg-white">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-gray-800">
          Historique des mouvements retirés ({historicalTransactions.length})
        </summary>
        <div className="space-y-3 border-t border-gray-100 p-4">
          <p className="text-sm text-gray-600">
            Toutes les périodes sont incluses. Ces mouvements sont conservés pour l’historique et ne sont pas inclus dans les soldes.
          </p>
          {historicalTransactions.length === 0 ? (
            <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-600">Aucun mouvement retiré pour le moment.</p>
          ) : filteredHistoricalTransactions.length > 0 ? (
            <FinancialTransactionList
              transactions={filteredHistoricalTransactions}
              categories={categories}
              rentals={rentals}
              members={members}
              canManage={false}
              onEdit={() => undefined}
              onArchive={() => undefined}
              onOpenRental={onOpenRental}
            />
          ) : (
            <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-600">Aucun mouvement retiré ne correspond aux filtres sélectionnés.</p>
          )}
        </div>
      </details>
    </>
  );
};
