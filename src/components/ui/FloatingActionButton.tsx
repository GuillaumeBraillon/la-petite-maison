import type { ReactNode } from "react";

interface FloatingActionButtonProps {
  label: string;
  icon: ReactNode;
  onClick: () => void;
}

/**
 * Bouton d'action flottant, affiché sur mobile uniquement (ROADMAP UX-01).
 * Il se place au-dessus de la barre de navigation du bas.
 */
export const FloatingActionButton = ({ label, icon, onClick }: FloatingActionButtonProps) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    title={label}
    className="sm:hidden fixed right-4 bottom-20 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-primary-600 text-white shadow-lg transition-colors hover:bg-primary-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
  >
    {icon}
  </button>
);
