import { useState, useRef, useEffect, useId } from "react";
import type { KeyboardEvent } from "react";
import type { ComboboxOption, ComboboxProps } from "../../componentProps";

export type { ComboboxOption };

// ------------------------------------------------------------
// Component
// ------------------------------------------------------------

/**
 * Champ de recherche avec liste de choix.
 * ROADMAP A11Y-01 : utilisable au clavier (flèches, Entrée, Échap) et annoncé
 * comme combobox / listbox par les lecteurs d'écran.
 */
export const Combobox = ({ label, value, options, onChange, onCreate, placeholder = "Rechercher…", disabled = false, error }: ComboboxProps) => {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const inputId = `${baseId}-input`;
  const listboxId = `${baseId}-listbox`;
  const optionId = (index: number): string => `${baseId}-option-${index}`;

  const selectedOption = options.find((o) => o.id === value);

  const filtered = options.filter((o) => o.label.toLowerCase().includes(search.toLowerCase()) || o.sublabel?.toLowerCase().includes(search.toLowerCase()));
  const canCreate = Boolean(onCreate && search.trim());
  // Les options filtrées, puis « Créer … » en dernière position s'il est proposé.
  const itemCount = filtered.length + (canCreate ? 1 : 0);

  const close = () => {
    setOpen(false);
    setSearch("");
    setActiveIndex(-1);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
    setActiveIndex(-1);
    if (!open) setOpen(true);
    if (!e.target.value) onChange("");
  };

  const handleSelect = (id: string) => {
    onChange(id);
    close();
  };

  const handleCreate = () => {
    if (onCreate && search.trim()) {
      onCreate(search.trim());
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  const handleFocus = () => {
    setSearch("");
    setOpen(true);
  };

  const activateItem = (index: number) => {
    if (index < filtered.length) handleSelect(filtered[index].id);
    else if (canCreate) handleCreate();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) setOpen(true);
      if (itemCount === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((current) => (current + step + itemCount) % itemCount);
    } else if (event.key === "Enter") {
      if (!open || activeIndex < 0 || activeIndex >= itemCount) return;
      // Ne pas soumettre le formulaire parent : Entrée choisit l'option active.
      event.preventDefault();
      activateItem(activeIndex);
    } else if (event.key === "Escape" && open) {
      // Ferme la liste sans fermer la modale qui contient le champ.
      event.stopPropagation();
      close();
    } else if (event.key === "Tab") {
      close();
    }
  };

  useEffect(() => {
    if (activeIndex < 0) return;
    document.getElementById(optionId(activeIndex))?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch("");
        setActiveIndex(-1);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const optionClass = (index: number, extra: string): string =>
    [`px-3 py-2 text-sm cursor-pointer ${extra}`, index === activeIndex ? "bg-primary-50" : ""].filter(Boolean).join(" ");

  return (
    <div className="flex flex-col gap-1" ref={containerRef}>
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-gray-700">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
          aria-invalid={error ? true : undefined}
          value={open ? search : (selectedOption?.label ?? "")}
          onChange={handleInputChange}
          onFocus={handleFocus}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          className={[
            "block w-full rounded-lg border px-3 py-2 pr-8 text-sm text-gray-900",
            "placeholder:text-gray-400 bg-white",
            "focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent",
            "disabled:bg-gray-50 disabled:text-gray-400 disabled:cursor-not-allowed",
            "transition-colors",
            error ? "border-red-400 focus:ring-red-400" : "border-gray-300",
          ].join(" ")}
        />
        {value && !disabled && (
          <button
            type="button"
            // Garde le focus dans le champ à la souris ; le clic (ou Entrée au clavier) efface.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onChange("")}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5"
            title="Effacer la sélection"
            aria-label="Effacer la sélection"
          >
            ✕
          </button>
        )}
        {open && (
          <ul id={listboxId} role="listbox" className="absolute z-50 mt-1 w-full rounded-lg border border-gray-200 bg-white shadow-lg max-h-56 overflow-y-auto">
            {filtered.length === 0 && !search.trim() && <li className="px-3 py-2 text-sm text-gray-400">Commencez à taper…</li>}
            {filtered.length === 0 && search.trim() && !onCreate && <li className="px-3 py-2 text-sm text-gray-400">Aucun résultat</li>}
            {filtered.map((o, index) => (
              <li
                key={o.id}
                id={optionId(index)}
                role="option"
                aria-selected={o.id === value}
                className={optionClass(index, "hover:bg-gray-50 flex items-baseline gap-1")}
                onMouseDown={() => handleSelect(o.id)}
              >
                <span>{o.label}</span>
                {o.sublabel && <span className="text-xs text-gray-400">— {o.sublabel}</span>}
              </li>
            ))}
            {canCreate && (
              <li
                id={optionId(filtered.length)}
                role="option"
                aria-selected={false}
                className={optionClass(filtered.length, "text-primary-600 hover:bg-primary-50 border-t border-gray-100 font-medium")}
                onMouseDown={handleCreate}
              >
                + Créer « {search.trim()} »
              </li>
            )}
          </ul>
        )}
      </div>
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
};
