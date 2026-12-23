import { useCallback, useState } from "react";
import type { RentalPaymentFilter, RentalStatus, RentalStatusFilter } from "../types";
import type { AppView } from "../components/app/AppShellLayout";
import type { DeepLinkTarget } from "../utils/deepLink";

/**
 * Vue affichée (pas de routeur) et filtres de la page Locations, avec les raccourcis
 * qui y mènent depuis le tableau de bord, les notifications et les liens d'email.
 */
export const useAppNavigation = () => {
  const [view, setView] = useState<AppView>("dashboard");
  const [rentalsStatusFilter, setRentalsStatusFilter] = useState<RentalStatusFilter>("all");
  const [rentalsOwnerFilter, setRentalsOwnerFilter] = useState<string | "all">("all");
  const [rentalsPaymentFilter, setRentalsPaymentFilter] = useState<RentalPaymentFilter>("all");
  const [rentalsYearFilter, setRentalsYearFilter] = useState<number | undefined>(undefined);
  const [rentalToOpenId, setRentalToOpenId] = useState<string | null>(null);

  const openRentals = (filters: { status?: RentalStatusFilter; ownerId?: string; payment?: RentalPaymentFilter; year?: number; rentalId?: string }): void => {
    setRentalToOpenId(filters.rentalId ?? null);
    setRentalsStatusFilter(filters.status ?? "all");
    setRentalsOwnerFilter(filters.ownerId ?? "all");
    setRentalsPaymentFilter(filters.payment ?? "all");
    setRentalsYearFilter(filters.year);
    setView("rentals");
  };

  const openRentalsWithStatus = (status: RentalStatus, year: number, ownerId?: string): void => openRentals({ status, year, ownerId });

  const openRentalsWithPayment = (payment: RentalPaymentFilter): void => openRentals({ payment });

  const openRental = (rentalId: string): void => openRentals({ rentalId });

  const handleInitialRentalOpenHandled = useCallback((rentalId: string): void => {
    setRentalToOpenId((currentId) => (currentId === rentalId ? null : currentId));
  }, []);

  const changeView = (nextView: AppView): void => {
    setRentalToOpenId(null);
    if (nextView === "rentals") {
      setRentalsStatusFilter("all");
      setRentalsOwnerFilter("all");
      setRentalsPaymentFilter("all");
      setRentalsYearFilter(undefined);
    }
    setView(nextView);
  };

  /** Ouvre la vue d'un lien d'email ; les filtres non précisés gardent leur valeur. */
  const openDeepLink = useCallback((target: DeepLinkTarget): void => {
    if (target.statusFilter) setRentalsStatusFilter(target.statusFilter);
    if (target.ownerFilter) setRentalsOwnerFilter(target.ownerFilter);
    setView(target.view);
  }, []);

  return {
    view,
    /** Change seulement la vue, sans toucher aux filtres (`setState`, identité stable). */
    showView: setView,
    rentalsStatusFilter,
    rentalsOwnerFilter,
    rentalsPaymentFilter,
    rentalsYearFilter,
    rentalToOpenId,
    changeView,
    openRentalsWithStatus,
    openRentalsWithPayment,
    openRental,
    handleInitialRentalOpenHandled,
    openDeepLink,
  };
};
