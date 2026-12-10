import { useEffect, useState } from "react";
import { isNewBuildAvailable } from "../utils/appUpdate";
import { logger } from "../services/logger";

// Vérification au retour au premier plan, et au plus toutes les 30 minutes sinon.
const CHECK_INTERVAL_MS = 30 * 60 * 1000;
const MIN_DELAY_BETWEEN_CHECKS_MS = 60 * 1000;

/**
 * ROADMAP PWA-01 : détecte qu'une nouvelle version de l'app a été mise en ligne
 * pendant que l'onglet (ou la PWA) restait ouvert. Production uniquement : en
 * développement, `/version.json` n'existe pas.
 */
export const useAppUpdate = (): boolean => {
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    if (!import.meta.env.PROD || updateAvailable) return;

    let lastCheck = 0;
    let cancelled = false;

    const check = async (): Promise<void> => {
      const now = Date.now();
      if (now - lastCheck < MIN_DELAY_BETWEEN_CHECKS_MS) return;
      lastCheck = now;
      try {
        const response = await fetch(`/version.json?t=${now}`, { cache: "no-store" });
        if (!response.ok) return;
        const remote: unknown = await response.json();
        if (!cancelled && isNewBuildAvailable(__APP_BUILD_ID__, remote)) {
          setUpdateAvailable(true);
        }
      } catch (error) {
        // Hors ligne ou réponse non JSON : on réessaiera plus tard.
        logger.debug("appUpdate", "Vérification de version impossible", error);
      }
    };

    const onVisibilityChange = (): void => {
      if (document.visibilityState === "visible") void check();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    const intervalId = window.setInterval(() => void check(), CHECK_INTERVAL_MS);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.clearInterval(intervalId);
    };
  }, [updateAvailable]);

  return updateAvailable;
};
