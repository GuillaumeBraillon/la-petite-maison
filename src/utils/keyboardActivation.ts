// ============================================================
// keyboardActivation.ts — Activer au clavier un élément cliquable
// ============================================================

import type { KeyboardEvent } from "react";

/**
 * Gestionnaire `onKeyDown` pour un élément cliquable qui n'est pas un `<button>`
 * (ROADMAP A11Y-01) : Entrée ou Espace déclenchent un vrai clic sur l'élément, donc
 * son `onClick` habituel. Les touches pressées sur un élément enfant (bouton, lien)
 * sont ignorées, pour ne pas déclencher deux actions à la fois.
 */
export const clickOnEnterOrSpace = (event: KeyboardEvent<HTMLElement>): void => {
  if (event.target !== event.currentTarget) return;
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  event.currentTarget.click();
};
