// ============================================================
// env.ts — Détection de l'environnement d'exécution
// ============================================================

/**
 * Vrai quand l'app tourne en local (serveur Vite, localhost) ou quand
 * `VITE_DISABLE_PUSH_IN_DEV=true`. Il n'existe qu'un projet Supabase (la prod) :
 * en local, aucune notification (push, in-app, email) ne doit partir vers la famille.
 */
export const isLocalEnv = (): boolean => {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  const explicitToggle = import.meta.env.VITE_DISABLE_PUSH_IN_DEV === "true";
  return import.meta.env.DEV || explicitToggle || host === "localhost" || host === "127.0.0.1";
};
