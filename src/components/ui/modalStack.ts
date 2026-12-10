// ============================================================
// modalStack.ts — Pile des modales ouvertes (ROADMAP A11Y-01)
// ============================================================

const openModals: string[] = [];

/** Enregistre une modale ouverte. Renvoie la fonction qui la retire de la pile. */
export const pushModal = (id: string): (() => void) => {
  openModals.push(id);
  return () => {
    const index = openModals.lastIndexOf(id);
    if (index !== -1) openModals.splice(index, 1);
  };
};

/** Vrai si la modale est au sommet de la pile : seule celle-ci réagit à Escape. */
export const isTopModal = (id: string): boolean => openModals[openModals.length - 1] === id;

/** Nombre de modales ouvertes : le défilement de la page reste bloqué tant qu'il en reste une. */
export const openModalCount = (): number => openModals.length;

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
  "[contenteditable='true']",
].join(",");

/** Éléments focusables d'un conteneur, dans l'ordre du document. */
export const getFocusableElements = (container: HTMLElement): HTMLElement[] => Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
