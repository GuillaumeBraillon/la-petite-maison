import { useCallback, useEffect, useMemo } from "react";
import type { Member } from "../../types";
import type { AppShellProps } from "../../componentProps";
import { version as appVersion } from "../../../package.json";
import { useError } from "../../contexts/ErrorContext";
import { AppDataProvider, type AppDataContextValue } from "../../contexts/AppDataContext";
import { usePWAInstall } from "../../hooks/usePWAInstall";
import { useWhatsNew } from "../../hooks/useWhatsNew";
import { usePushNotifications } from "../../hooks/usePushNotifications";
import { useAppData } from "../../hooks/useAppData";
import { useAppNavigation } from "../../hooks/useAppNavigation";
import { useDebugImpersonation } from "../../hooks/useDebugImpersonation";
import { signOut } from "../../services/authService";
import { clearDeepLinkFromUrl, parseDeepLink } from "../../utils/deepLink";
import { ErrorModal } from "../ui/ErrorModal";
import { WhatsNewModal } from "../ui/WhatsNewModal";
import { LoadingScreen } from "../ui/LoadingScreen";
import { AppShellLayout } from "./AppShellLayout";
import { AppViewRouter } from "./AppViewRouter";
import { DebugImpersonationBanner } from "./DebugImpersonationBanner";
import { canAccessView, getAvailableNavItems } from "./navItems";

/** Application d'un membre autorisé : données partagées, navigation et vues. */
export const AppShell = ({ session }: AppShellProps) => {
  const { error, clearError } = useError();
  const { install, isInstallable } = usePWAInstall();
  const { shouldShow: showWhatsNew, entries: whatsNewEntries, dismiss: dismissWhatsNew } = useWhatsNew();
  const { isSupported: pushSupported, isSubscribed: pushSubscribed } = usePushNotifications();
  const navigation = useAppNavigation();
  const { view, showView, openDeepLink } = navigation;

  // Deep link depuis un email : ?view=rentals&status=pending
  const handleDataLoaded = useCallback(
    (member: Member | null): void => {
      const target = parseDeepLink(window.location.search, member);
      if (target) openDeepLink(target);
      clearDeepLinkFromUrl();
    },
    [openDeepLink]
  );

  const { currentMember, members, rentals, loading, refresh, setCurrentMemberEmailNotifications, saveRentalLocally, removeRentalLocally } = useAppData(
    session,
    handleDataLoaded
  );
  const { canUseDebugImpersonation, effectiveCurrentMember, setDebugMemberId } = useDebugImpersonation(currentMember, members);
  const appData = useMemo<AppDataContextValue>(
    () => ({
      currentMember: effectiveCurrentMember,
      members,
      rentals,
      refresh: async () => {
        await refresh();
      },
      saveRentalLocally,
      removeRentalLocally,
    }),
    [effectiveCurrentMember, members, rentals, refresh, saveRentalLocally, removeRentalLocally]
  );

  // Rediriger vers le calendrier si la vue n'est pas accessible au rôle du membre.
  useEffect(() => {
    if (effectiveCurrentMember && !canAccessView(view, effectiveCurrentMember)) {
      showView("calendar");
    }
  }, [effectiveCurrentMember, view, showView]);

  return (
    <>
      <AppShellLayout
        session={session}
        currentMember={currentMember}
        view={view}
        navItems={getAvailableNavItems(effectiveCurrentMember)}
        pushSupported={pushSupported}
        pushSubscribed={pushSubscribed}
        isInstallable={isInstallable}
        appVersion={appVersion}
        onViewChange={navigation.changeView}
        onLogout={signOut}
        onInstall={() => {
          void install();
        }}
        onMemberEmailToggled={setCurrentMemberEmailNotifications}
      >
        {canUseDebugImpersonation && currentMember && effectiveCurrentMember && !loading && (
          <DebugImpersonationBanner
            actualMember={currentMember}
            effectiveMember={effectiveCurrentMember}
            members={members}
            sessionEmail={session.user.email ?? null}
            onChange={setDebugMemberId}
          />
        )}

        {loading ? (
          <LoadingScreen />
        ) : (
          <AppDataProvider value={appData}>
            <AppViewRouter
              view={view}
              rentalsStatusFilter={navigation.rentalsStatusFilter}
              rentalsOwnerFilter={navigation.rentalsOwnerFilter}
              rentalsPaymentFilter={navigation.rentalsPaymentFilter}
              rentalsYearFilter={navigation.rentalsYearFilter}
              rentalToOpenId={navigation.rentalToOpenId}
              onOpenRentalsWithStatus={navigation.openRentalsWithStatus}
              onOpenRentalsWithPayment={navigation.openRentalsWithPayment}
              onOpenSuggestions={() => navigation.changeView("suggestions")}
              onOpenRental={navigation.openRental}
              onInitialRentalOpenHandled={navigation.handleInitialRentalOpenHandled}
            />
          </AppDataProvider>
        )}
      </AppShellLayout>

      {error && <ErrorModal error={error} onClose={clearError} />}
      {showWhatsNew && <WhatsNewModal entries={whatsNewEntries} onDismiss={dismissWhatsNew} />}
    </>
  );
};
