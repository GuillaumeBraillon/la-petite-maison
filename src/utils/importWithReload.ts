// ============================================================
// importWithReload.ts — Import dynamique robuste aux déploiements
// ============================================================

const RELOAD_KEY = "chunk_reload_at";
const RELOAD_COOLDOWN_MS = 10_000;

const readLastReload = (): number => {
  try {
    return Number(window.sessionStorage.getItem(RELOAD_KEY) ?? 0);
  } catch {
    return 0;
  }
};

const writeLastReload = (value: number | null): void => {
  try {
    if (value === null) window.sessionStorage.removeItem(RELOAD_KEY);
    else window.sessionStorage.setItem(RELOAD_KEY, String(value));
  } catch {
    // sessionStorage indisponible (navigation privée stricte) : on ignore.
  }
};

/**
 * Charge un module dynamique ; en cas d'échec, recharge la page une fois (ROADMAP FE-04).
 * Après un déploiement, un onglet resté ouvert demande un ancien fichier JS qui n'existe
 * plus (404). Recharger récupère la nouvelle version. Si l'échec se répète dans les
 * 10 secondes, l'erreur remonte normalement (pas de boucle de rechargement).
 */
export const importWithReload = async <T>(load: () => Promise<T>): Promise<T> => {
  try {
    const module = await load();
    writeLastReload(null);
    return module;
  } catch (error) {
    if (typeof window === "undefined" || Date.now() - readLastReload() < RELOAD_COOLDOWN_MS) throw error;
    writeLastReload(Date.now());
    window.location.reload();
    // La page se recharge : on ne résout jamais, pour ne pas afficher d'erreur entre-temps.
    return new Promise<T>(() => undefined);
  }
};
