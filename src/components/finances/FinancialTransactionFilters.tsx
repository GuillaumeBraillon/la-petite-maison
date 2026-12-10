import type { FinancialCategory, FinancialTransactionFilters as Filters, Member } from "../../types";

const TYPE_FILTERS = [
  { id: "all", label: "Tous" },
  { id: "income", label: "Revenus" },
  { id: "expense", label: "Dépenses" },
] as const;

const SELECT_CLASS_NAME =
  "min-h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm font-normal text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600";

interface FinancialTransactionFiltersProps {
  filters: Filters;
  categories: FinancialCategory[];
  owners: Member[];
  onChange: (filters: Filters) => void;
}

/** Filtres de la liste des mouvements : type, catégorie et propriétaire. */
export const FinancialTransactionFilters = ({ filters, categories, owners, onChange }: FinancialTransactionFiltersProps) => (
  <>
    <div role="group" aria-label="Filtrer les mouvements par type" className="grid min-w-0 grid-cols-3 gap-2 rounded-xl bg-gray-100 p-1">
      {TYPE_FILTERS.map((filter) => (
        <button
          key={filter.id}
          type="button"
          aria-pressed={filters.type === filter.id}
          onClick={() => onChange({ ...filters, type: filter.id })}
          className={[
            "min-h-11 rounded-lg px-2 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2",
            filters.type === filter.id ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900",
          ].join(" ")}
        >
          {filter.label}
        </button>
      ))}
    </div>
    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      <label className="flex flex-col gap-1 text-sm font-medium text-gray-700">
        Catégorie
        <select
          aria-label="Filtrer les mouvements par catégorie"
          value={filters.categoryId}
          onChange={(event) => onChange({ ...filters, categoryId: event.target.value })}
          className={SELECT_CLASS_NAME}
        >
          <option value="all">Toutes les catégories</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium text-gray-700">
        Propriétaire
        <select
          aria-label="Filtrer les mouvements par propriétaire"
          value={filters.ownerId}
          onChange={(event) => onChange({ ...filters, ownerId: event.target.value })}
          className={SELECT_CLASS_NAME}
        >
          <option value="all">Tous les propriétaires</option>
          {owners.map((owner) => (
            <option key={owner.id} value={owner.id}>
              {owner.firstName} {owner.lastName}
            </option>
          ))}
        </select>
      </label>
    </div>
  </>
);
