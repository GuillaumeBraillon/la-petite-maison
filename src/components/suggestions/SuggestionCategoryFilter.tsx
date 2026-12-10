import type { SuggestionCategory } from "../../types";
import { SUGGESTION_CATEGORY_LABEL_MAP } from "../../services/suggestionCategories";
import { Select } from "../ui/Select";

type CategoryFilterValue = SuggestionCategory | "all";

interface SuggestionCategoryFilterProps {
  value: CategoryFilterValue;
  /** Catégories dans l'ordre d'affichage (les plus actives d'abord). */
  categories: SuggestionCategory[];
  countFor: (category: SuggestionCategory) => number;
  totalCount: number;
  onChange: (value: CategoryFilterValue) => void;
}

const chipClassName = (active: boolean) =>
  [
    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500",
    active ? "border-primary-600 bg-primary-600 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50",
  ].join(" ");

const countClassName = (active: boolean) =>
  ["inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-xs", active ? "bg-white/20 text-white" : "bg-gray-100 text-gray-500"].join(" ");

/**
 * Barre de filtre des Suggestions : pastilles « Toutes » + une par catégorie (avec leur nombre)
 * sur ordinateur ; liste déroulante sur mobile, où les libellés longs prendraient plusieurs lignes.
 */
export const SuggestionCategoryFilter = ({ value, categories, countFor, totalCount, onChange }: SuggestionCategoryFilterProps) => (
  <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
    <div className="md:hidden">
      <Select id="suggestion-category-mobile" label="Afficher" value={value} onChange={(event) => onChange(event.target.value as CategoryFilterValue)}>
        <option value="all">Toutes les suggestions ({totalCount})</option>
        {categories.map((category) => (
          <option key={category} value={category}>
            {SUGGESTION_CATEGORY_LABEL_MAP[category]} ({countFor(category)})
          </option>
        ))}
      </Select>
    </div>

    <div role="group" aria-label="Afficher les suggestions" className="hidden flex-wrap items-center gap-2 md:flex">
      <span className="mr-1 text-sm font-medium text-gray-600">Afficher :</span>
      <button type="button" onClick={() => onChange("all")} aria-pressed={value === "all"} className={chipClassName(value === "all")}>
        Toutes
        <span className={countClassName(value === "all")}>{totalCount}</span>
      </button>
      {categories.map((category) => (
        <button key={category} type="button" onClick={() => onChange(category)} aria-pressed={value === category} className={chipClassName(value === category)}>
          {SUGGESTION_CATEGORY_LABEL_MAP[category]}
          <span className={countClassName(value === category)}>{countFor(category)}</span>
        </button>
      ))}
    </div>
  </div>
);
