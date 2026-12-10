import { lazy, Suspense, useEffect } from "react";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { ErrorProvider, useError } from "./contexts/ErrorContext";
import { ToastProvider } from "./contexts/ToastContext";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ToastViewport } from "./components/ui/ToastViewport";
import { AppUpdateBanner } from "./components/ui/AppUpdateBanner";
import { LoadingScreen } from "./components/ui/LoadingScreen";
import { LoginScreen } from "./components/Auth/LoginScreen";
import { PasswordRecovery } from "./components/Auth/PasswordRecovery";
import { UnauthorizedView } from "./components/Auth/UnauthorizedView";
import { AppShell } from "./components/app/AppShell";
import { useAuthSession } from "./hooks/useAuthSession";
import { useAuthorization } from "./hooks/useAuthorization";
import { signOut } from "./services/authService";
import { importWithReload } from "./utils/importWithReload";

// ------------------------------------------------------------
// Root — session et autorisation (ROADMAP FE-06 : la logique vit dans les hooks)
// ------------------------------------------------------------

const AppRoot = () => {
  const { session, authLoading, recoveryMode, exitRecoveryMode, hashError } = useAuthSession();
  const { setError } = useError();
  const { isAuthorized, loading: authorizationLoading, error: authorizationError } = useAuthorization(session);

  useEffect(() => {
    if (authorizationError) {
      setError({
        message: authorizationError,
        context: "Vérification autorisation",
      });
    }
  }, [authorizationError, setError]);

  if (authLoading) {
    return <LoadingScreen fullScreen />;
  }

  if (!session) {
    return <LoginScreen error={hashError ?? authorizationError} />;
  }

  if (recoveryMode) {
    return <PasswordRecovery onContinue={exitRecoveryMode} />;
  }

  if (authorizationLoading || isAuthorized === null) {
    return <LoadingScreen fullScreen />;
  }

  if (!isAuthorized) {
    return <UnauthorizedView userEmail={session.user.email ?? undefined} onLogout={signOut} />;
  }

  return <AppShell session={session} />;
};

// ------------------------------------------------------------
// App — wrapper avec providers
// ------------------------------------------------------------

// ROADMAP PERF-01 : la page publique (/presentation) n'est chargée que si on la visite.
const PublicPage = lazy(async () => {
  const module = await importWithReload(() => import("./pages/PublicPage"));
  return { default: module.PublicPage };
});

const App = () => {
  const isPublicPath = window.location.pathname === "/presentation";

  return (
    <ErrorBoundary>
      <ErrorProvider>
        <ToastProvider>
          {isPublicPath ? (
            <Suspense fallback={<LoadingScreen fullScreen />}>
              <PublicPage />
            </Suspense>
          ) : (
            <AppRoot />
          )}
          <ToastViewport />
          <AppUpdateBanner />
          <Analytics />
          <SpeedInsights />
        </ToastProvider>
      </ErrorProvider>
    </ErrorBoundary>
  );
};

export default App;
