import { useCallback, useState } from "react";
import type { RentalViewMode } from "../types";

const STORAGE_KEY = "rentals_view_mode";

const readStoredMode = (): RentalViewMode => {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "table" ? "table" : "cards";
  } catch {
    return "cards";
  }
};

/**
 * Affichage choisi pour la liste des locations (ROADMAP UX-02), mémorisé sur
 * l'appareil : chacun retrouve son choix à la prochaine visite.
 */
export const useRentalsViewMode = (): [RentalViewMode, (mode: RentalViewMode) => void] => {
  const [mode, setMode] = useState<RentalViewMode>(readStoredMode);

  const changeMode = useCallback((next: RentalViewMode) => {
    setMode(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Stockage indisponible (navigation privée) : le choix vaut pour la visite en cours.
    }
  }, []);

  return [mode, changeMode];
};
