// ============================================================
// parisDate.ts — Jour calendaire à Paris
// ============================================================

const PARIS_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Jour (AAAA-MM-JJ) à Paris d'une date ou d'un horodatage (ROADMAP FIN-06).
 * Une date seule est rendue telle quelle. Un horodatage est converti à l'heure de Paris :
 * `"2026-07-31T22:30:00Z"` donne `"2026-08-01"`, alors que `slice(0, 10)` donnerait le 31 juillet.
 *
 * @returns Le jour, ou `null` si la valeur n'est pas une date valide.
 */
export const toParisDateString = (value: string): string | null => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return PARIS_DATE_FORMATTER.format(date);
};

/** Jour (AAAA-MM-JJ) qu'il est actuellement à Paris. */
export const getParisTodayString = (now: Date = new Date()): string => PARIS_DATE_FORMATTER.format(now);
