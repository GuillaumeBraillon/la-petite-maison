import { lazy, Suspense } from "react";
import type { RentalPaymentFilter, RentalStatus, RentalStatusFilter } from "../../types";
import { CalendarPage } from "../../pages/CalendarPage";
import { DashboardPage } from "../../pages/DashboardPage";
import { MembersPage } from "../../pages/MembersPage";
import { RentalsPage } from "../../pages/RentalsPage";
import type { AppView } from "./AppShellLayout";
import { SuggestionsPage } from "../../pages/SuggestionsPage";
import { LoadingScreen } from "../ui/LoadingScreen";
import { importWithReload } from "../../utils/importWithReload";

const FinancialsPage = lazy(async () => {
  const module = await importWithReload(() => import("../../pages/FinancialsPage"));
  return { default: module.FinancialsPage };
});

interface AppViewRouterProps {
  view: AppView;
  rentalsStatusFilter: RentalStatusFilter;
  rentalsOwnerFilter: string | "all";
  rentalsPaymentFilter: RentalPaymentFilter;
  rentalsYearFilter?: number;
  rentalToOpenId: string | null;
  onOpenRentalsWithStatus: (status: RentalStatus, year: number, ownerId?: string) => void;
  onOpenRentalsWithPayment: (payment: RentalPaymentFilter) => void;
  onOpenSuggestions: () => void;
  onOpenRental: (rentalId: string) => void;
  onInitialRentalOpenHandled: (rentalId: string) => void;
}

/** Page de la vue courante. Les données partagées viennent de `AppDataContext` (ROADMAP FE-06). */
export const AppViewRouter = ({
  view,
  rentalsStatusFilter,
  rentalsOwnerFilter,
  rentalsPaymentFilter,
  rentalsYearFilter,
  rentalToOpenId,
  onOpenRentalsWithStatus,
  onOpenRentalsWithPayment,
  onOpenSuggestions,
  onOpenRental,
  onInitialRentalOpenHandled,
}: AppViewRouterProps) => {
  switch (view) {
    case "dashboard":
      return (
        <DashboardPage
          onOpenRentalsWithStatus={onOpenRentalsWithStatus}
          onOpenRentalsWithPayment={onOpenRentalsWithPayment}
          onOpenSuggestions={onOpenSuggestions}
        />
      );
    case "rentals":
      return (
        <RentalsPage
          initialStatusFilter={rentalsStatusFilter}
          initialOwnerFilter={rentalsOwnerFilter}
          initialPaymentFilter={rentalsPaymentFilter}
          initialYearFilter={rentalsYearFilter}
          initialRentalIdToOpen={rentalToOpenId}
          onInitialRentalOpenHandled={onInitialRentalOpenHandled}
        />
      );
    case "calendar":
      return <CalendarPage />;
    case "suggestions":
      return <SuggestionsPage />;
    case "finances":
      return (
        <Suspense fallback={<LoadingScreen />}>
          <FinancialsPage onOpenRental={onOpenRental} />
        </Suspense>
      );
    case "members":
      return <MembersPage />;
  }
};
