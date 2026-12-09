/**
 * Renvoie l'URL seulement si elle pointe vers la même origine que l'application,
 * sous forme de chemin relatif ("/…"). Sinon renvoie `undefined`.
 *
 * Utilisé pour les URL de notifications (stockées en base) avant toute navigation :
 * un schéma `javascript:`, `data:` ou un domaine externe est ignoré.
 */
export const toSafeInternalUrl = (value: string | null | undefined): string | undefined => {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) return undefined;

  try {
    const origin = window.location.origin;
    const parsed = new URL(trimmed, origin);
    if (parsed.origin !== origin) return undefined;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return undefined;
  }
};
