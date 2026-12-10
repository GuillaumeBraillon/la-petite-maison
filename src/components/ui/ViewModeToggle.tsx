import type { ReactNode } from "react";

export interface ViewModeOption<T extends string> {
  value: T;
  label: string;
  icon: ReactNode;
}

interface ViewModeToggleProps<T extends string> {
  value: T;
  options: ViewModeOption<T>[];
  onChange: (value: T) => void;
  /** Description du groupe pour les lecteurs d'écran (ex. « Affichage des locations »). */
  label: string;
  /** Ex. `w-full sm:w-auto` : pleine largeur sur mobile, les boutons se partagent alors la place. */
  className?: string;
}

/**
 * Choix d'affichage (ex. cartes ou tableau) : boutons côte à côte avec icône et
 * texte, le bouton actif est mis en évidence (`aria-pressed`).
 */
export const ViewModeToggle = <T extends string>({ value, options, onChange, label, className = "" }: ViewModeToggleProps<T>) => (
  <div role="group" aria-label={label} className={["flex rounded-lg border border-gray-200 bg-white p-0.5", className].join(" ")}>
    {options.map((option) => {
      const active = option.value === value;
      return (
        <button
          key={option.value}
          type="button"
          aria-pressed={active}
          onClick={() => onChange(option.value)}
          className={[
            "inline-flex flex-1 sm:flex-none items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500",
            active ? "bg-primary-600 text-white" : "text-gray-600 hover:bg-gray-100",
          ].join(" ")}
        >
          {option.icon}
          {option.label}
        </button>
      );
    })}
  </div>
);
