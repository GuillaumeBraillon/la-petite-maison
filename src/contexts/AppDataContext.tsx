import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import type { Member, Rental } from "../types";

/**
 * Données partagées par toutes les vues (ROADMAP FE-06) : plus besoin de les faire
 * descendre de composant en composant. `currentMember` est le membre effectif
 * (celui qu'un admin incarne en mode debug, sinon le membre connecté).
 */
export interface AppDataContextValue {
  currentMember: Member | null;
  members: Member[];
  rentals: Rental[];
  /** Recharge tout (membre courant, membres, locations). */
  refresh: () => Promise<void>;
  /** Après une création ou une modification : remplace la location sans tout recharger. */
  saveRentalLocally: (rental: Rental) => void;
  /** Après une suppression. */
  removeRentalLocally: (rentalId: string) => void;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

interface AppDataProviderProps {
  value: AppDataContextValue;
  children: ReactNode;
}

export const AppDataProvider = ({ value, children }: AppDataProviderProps) => <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;

// eslint-disable-next-line react-refresh/only-export-components
export const useAppDataContext = (): AppDataContextValue => {
  const context = useContext(AppDataContext);
  if (!context) throw new Error("useAppDataContext doit être utilisé dans AppDataProvider.");
  return context;
};
