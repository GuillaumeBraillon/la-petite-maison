/**
 * notificationFormat.ts — Dates, nuits et montants tels qu'ils apparaissent dans les notifications.
 *
 * Code pur, sans dépendance : il sert à l'application (réexporté par `src/utils/rentalUtils.ts`
 * et `src/utils/parisDate.ts`) et aux Edge Functions (Deno), pour que le serveur écrive
 * exactement les mêmes textes que le navigateur (ROADMAP NOTIF-01).
 */

const PARIS_TIME_ZONE = "Europe/Paris";

const PARIS_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: PARIS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

// Fuseau de Paris explicite : le serveur tourne en UTC, et une arrivée le 5 juillet à 0 h 30
// (heure de Paris) ne doit pas s'afficher « 04/07 ».
const FRENCH_DATE_FORMATTER = new Intl.DateTimeFormat("fr-FR", {
  timeZone: PARIS_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const DAY_IN_MS = 1000 * 60 * 60 * 24;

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

/**
 * Formate une date ISO en JJ/MM/AAAA, à l'heure de Paris.
 * Retourne "date inconnue" si la valeur est absente ou invalide.
 */
export const formatDate = (iso: string | undefined): string => {
  if (!iso) return "date inconnue";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "date inconnue";
  return FRENCH_DATE_FORMATTER.format(d);
};

/** `singular` si count <= 1, sinon `plural`. */
export const pluralize = (count: number, singular: string, plural: string): string => (count <= 1 ? singular : plural);

/** Montant en euros (ex. 12 → "12 €"). */
export const formatEuro = (value: number): string => `${value} €`;

/** Montant journalier avec deux décimales (ex. 1.5 → "1.50 €/j"). */
export const formatEuroPerDay = (value: number): string => `${value.toFixed(2)} €/j`;

/**
 * Écart en jours calendaires, à l'heure de Paris, entre deux dates : l'heure est
 * ignorée (du samedi 23 h au dimanche 9 h = 1 jour ; du samedi 9 h au samedi 23 h = 0).
 * La location se paie à la nuit : on compte les nuits, pas les heures.
 *
 * @returns Le nombre de jours (négatif si `toIso` est avant `fromIso`), 0 si une date est invalide.
 */
export const getParisDayOffset = (fromIso: string, toIso: string): number => {
  const from = toParisDateString(fromIso);
  const to = toParisDateString(toIso);
  if (!from || !to) return 0;
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_IN_MS);
};

/**
 * Nombre de nuits d'une location : jours calendaires (heure de Paris) entre
 * l'arrivée et le départ, au moins 1. Doit rester identique à la fonction SQL
 * `auto_rental_price` (tarif automatique).
 */
export const getDurationDays = (startIso: string, endIso: string): number => Math.max(1, getParisDayOffset(startIso, endIso));

/**
 * Total d'une location (tarif + électricité), arrondi au centime (ROADMAP FIN-06) :
 * l'addition de flottants donnerait par exemple 70.1 + 12.2 = 82.30000000000001.
 */
export const computeRentalTotal = (price: number, electricityCost?: number | null): number => Math.round((price + (electricityCost ?? 0)) * 100) / 100;

/**
 * Montant dû pour une location (ROADMAP FIN-01) : le total final s'il est saisi,
 * sinon tarif + électricité. C'est la règle du trigger SQL qui crée le revenu au
 * paiement (`total_price`, sinon `price + electricity_cost`). Une location gratuite reste à 0 €.
 */
export const getRentalAmountDue = (rental: { price: number; electricityCost?: number | null; totalPrice?: number | null }): number =>
  rental.totalPrice ?? computeRentalTotal(rental.price, rental.electricityCost);

export type ActualDatesInput = { startDate: string; endDate: string; actualStartDate?: string; actualEndDate?: string };

/**
 * Décalage, en jours (heure de Paris), entre les dates réelles et les dates prévues.
 * L'heure est ignorée : partir à 12 h 01 au lieu de 12 h ne change rien.
 */
export const getActualDayOffsets = ({ startDate, endDate, actualStartDate, actualEndDate }: ActualDatesInput): { arrival: number; departure: number } => ({
  arrival: actualStartDate ? getParisDayOffset(startDate, actualStartDate) : 0,
  departure: actualEndDate ? getParisDayOffset(endDate, actualEndDate) : 0,
});

/** Vrai si l'arrivée ou le départ réel tombe un autre jour que prévu. */
export const hasActualDatesChanged = (params: ActualDatesInput): boolean => {
  const { arrival, departure } = getActualDayOffsets(params);
  return arrival !== 0 || departure !== 0;
};
