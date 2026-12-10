import { RefreshCw } from "lucide-react";
import { useAppUpdate } from "../../hooks/useAppUpdate";

/**
 * Bandeau « nouvelle version disponible » (ROADMAP PWA-01). Un seul bouton,
 * qui recharge la page pour charger la nouvelle version.
 */
export const AppUpdateBanner = () => {
  const updateAvailable = useAppUpdate();
  if (!updateAvailable) return null;

  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[70] flex justify-center px-3 pt-3 pointer-events-none">
      <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl bg-primary-600 px-4 py-3 text-white shadow-lg">
        <p className="flex-1 text-sm font-medium">Une nouvelle version de l&apos;application est disponible.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-primary-700 hover:bg-primary-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary-600"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Mettre à jour
        </button>
      </div>
    </div>
  );
};
