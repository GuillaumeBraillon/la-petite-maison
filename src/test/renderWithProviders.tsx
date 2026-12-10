import { useCallback, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ErrorProvider } from "../contexts/ErrorContext";
import { ToastProvider } from "../contexts/ToastContext";
import { AppDataProvider } from "../contexts/AppDataContext";
import type { Member, Rental } from "../types";
import { removeRental, upsertRental } from "../utils/rentalCollection";

interface TestAppDataProps {
  currentMember: Member | null;
  members?: Member[];
  initialRentals?: Rental[];
  refresh?: () => Promise<void>;
  children: ReactNode;
}

/** Fournit les contextes de l'app (erreurs, toasts, données) avec un état local de locations, comme `useAppData`. */
export const TestAppProviders = ({ currentMember, members = [], initialRentals = [], refresh, children }: TestAppDataProps) => {
  const [rentals, setRentals] = useState(initialRentals);
  const saveRentalLocally = useCallback((rental: Rental) => setRentals((current) => upsertRental(current, rental)), []);
  const removeRentalLocally = useCallback((rentalId: string) => setRentals((current) => removeRental(current, rentalId)), []);
  const value = useMemo(
    () => ({ currentMember, members, rentals, refresh: refresh ?? (async () => undefined), saveRentalLocally, removeRentalLocally }),
    [currentMember, members, rentals, refresh, saveRentalLocally, removeRentalLocally]
  );

  return (
    <ErrorProvider>
      <ToastProvider>
        <AppDataProvider value={value}>{children}</AppDataProvider>
      </ToastProvider>
    </ErrorProvider>
  );
};
