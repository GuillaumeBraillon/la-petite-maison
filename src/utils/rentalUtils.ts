// ============================================================
// rentalUtils.ts — Utilitaires purs pour locations/notifications
// ============================================================

import type { Member, Rental } from "../types";

const toTime = (iso: string): number => new Date(iso).getTime();

/**
 * Locations en attente ou confirmées dont les dates chevauchent celles proposées
 * (ROADMAP DATA-09, décision D1 : on avertit sans bloquer).
 * Deux séjours qui se suivent (fin = début, ex. dimanche midi) ne se chevauchent pas.
 *
 * @param rentals - Toutes les locations connues.
 * @param candidate - Dates proposées, et `id` de la location modifiée (exclue de la recherche).
 * @returns Les locations en conflit, triées par date de début.
 */
export const findOverlappingRentals = (rentals: Rental[], candidate: { id?: string; startDate: string; endDate: string }): Rental[] => {
  const start = toTime(candidate.startDate);
  const end = toTime(candidate.endDate);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return [];

  return rentals
    .filter(
      (rental) =>
        rental.id !== candidate.id &&
        (rental.status === "pending" || rental.status === "confirmed") &&
        toTime(rental.startDate) < end &&
        start < toTime(rental.endDate)
    )
    .sort((a, b) => toTime(a.startDate) - toTime(b.startDate));
};

/**
 * Une location confirmée dont on déplace les dates doit être revalidée
 * (ROADMAP DATA-10, décision D2). Compare des instants, pas des chaînes :
 * la base et le formulaire ne formatent pas les dates de la même façon.
 */
export const requiresRevalidation = (previous: Pick<Rental, "status" | "startDate" | "endDate">, next: { startDate: string; endDate: string }): boolean =>
  previous.status === "confirmed" && (toTime(previous.startDate) !== toTime(next.startDate) || toTime(previous.endDate) !== toTime(next.endDate));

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
export const getRentalAmountDue = (rental: Pick<Rental, "price" | "electricityCost" | "totalPrice">): number =>
  rental.totalPrice ?? computeRentalTotal(rental.price, rental.electricityCost);

/** Champs que le formulaire de location peut modifier. Le paiement n'en fait pas partie : il a son propre bouton. */
const RENTAL_FORM_FIELDS = [
  "startDate",
  "endDate",
  "ownerId",
  "subMemberId",
  "guestCount",
  "price",
  "status",
  "notes",
  "electricityCost",
  "totalPrice",
  "actualStartDate",
  "actualEndDate",
] as const satisfies readonly (keyof Rental)[];

type RentalFormField = (typeof RENTAL_FORM_FIELDS)[number];

const DATE_FIELDS: ReadonlySet<RentalFormField> = new Set(["startDate", "endDate", "actualStartDate", "actualEndDate"]);

const isSameFieldValue = (field: RentalFormField, previous: unknown, next: unknown): boolean => {
  // null (base) et undefined (formulaire) veulent dire « vide »
  const before = previous ?? undefined;
  const after = next ?? undefined;
  if (before === undefined || after === undefined) return before === after;
  // La base et le formulaire ne formatent pas les dates de la même façon : on compare des instants.
  if (DATE_FIELDS.has(field) && typeof before === "string" && typeof after === "string") return toTime(before) === toTime(after);
  return before === after;
};

/**
 * Ne garde que les champs du formulaire réellement modifiés (ROADMAP DATA-07).
 * Envoyer la ligne entière écraserait une action concurrente : un paiement saisi
 * pendant que le formulaire était ouvert serait annulé. Un champ vidé reste présent
 * avec la valeur `undefined`, que le mapper traduit en `null`.
 */
export const buildRentalChanges = (previous: Rental, next: Partial<Omit<Rental, "id" | "createdAt" | "updatedAt">>): Partial<Pick<Rental, RentalFormField>> => {
  const changes: Partial<Pick<Rental, RentalFormField>> = {};
  for (const field of RENTAL_FORM_FIELDS) {
    if (!(field in next)) continue;
    if (!isSameFieldValue(field, previous[field], next[field])) {
      (changes as Record<RentalFormField, unknown>)[field] = next[field];
    }
  }
  return changes;
};

/** Nom affiché d'un membre : son libellé, sinon prénom + nom. */
export const getMemberDisplayName = (member: Pick<Member, "label" | "firstName" | "lastName">): string =>
  member.label || `${member.firstName} ${member.lastName}`.trim();

/**
 * Qui occupe la maison pour une location : le membre « Famille & Amis » s'il y en a un,
 * sinon le propriétaire ; `ownerName` est renseigné seulement quand il diffère du locataire.
 */
export const getRentalTenantNames = (
  rental: Pick<Rental, "ownerId" | "subMemberId">,
  members: Pick<Member, "id" | "label" | "firstName" | "lastName">[]
): { tenantName?: string; ownerName?: string } => {
  const owner = members.find((member) => member.id === rental.ownerId);
  const subMember = rental.subMemberId ? members.find((member) => member.id === rental.subMemberId) : undefined;
  const ownerName = owner ? getMemberDisplayName(owner) : undefined;
  if (!subMember) return { tenantName: ownerName };
  return { tenantName: getMemberDisplayName(subMember), ownerName };
};

/**
 * Retrouve une location par son id dans la liste à jour.
 * Sert à afficher une fiche toujours fraîche après un rechargement (ROADMAP DATA-02).
 *
 * @returns La location, ou `null` si l'id est vide ou si elle n'existe plus.
 */
export const findRentalById = (rentals: Rental[], id: string | null | undefined): Rental | null => {
  if (!id) return null;
  return rentals.find((rental) => rental.id === id) ?? null;
};

/**
 * Formate une date ISO en chaîne lisible FR (JJ/MM/AAAA).
 * Retourne "date inconnue" si la valeur est absente ou invalide.
 *
 * @param iso - Date ISO ou undefined
 * @returns Chaîne formatée (ex. "31/12/2024") ou "date inconnue"
 */
export const formatDate = (iso: string | undefined): string => {
  if (!iso) return "date inconnue";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "date inconnue";
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
};

/**
 * Retourne le bon libellé selon le nombre (singulier / pluriel).
 *
 * @param count - Nombre à tester
 * @param singular - Forme singulière
 * @param plural - Forme plurielle
 * @returns `singular` si count <= 1, sinon `plural`
 */
export const pluralize = (count: number, singular: string, plural: string): string => (count <= 1 ? singular : plural);

/**
 * Formate un nombre en chaîne euro simple (ex: 12 → "12 €").
 *
 * @param value - Valeur numérique en euros
 * @returns Chaîne formatée en euros
 */
export const formatEuro = (value: number): string => `${value} €`;

/**
 * Formate un montant journalier en euros avec deux décimales (ex: 1.5 → "1.50 €/j").
 *
 * @param value - Montant numérique
 * @returns Chaîne formatée avec "/j"
 */
export const formatEuroPerDay = (value: number): string => `${value.toFixed(2)} €/j`;

/**
 * Calcule le nombre de jours entre deux dates ISO.
 * Arrondit au jour le plus proche et garantit au moins 1 jour.
 *
 * @param startIso - Date de début en ISO
 * @param endIso - Date de fin en ISO
 * @returns Nombre de jours (>= 1)
 */
export const getDurationDays = (startIso: string, endIso: string): number => {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  const dayInMs = 1000 * 60 * 60 * 24;
  const diffInDays = (end - start) / dayInMs;
  return Math.max(1, Math.round(diffInDays));
};

/**
 * Normalise un email : trim + lowercase. Retourne `null` si vide.
 *
 * @param email - Email brut ou null/undefined
 * @returns Email normalisé ou null
 */
export const normalizeEmail = (email: string | null | undefined): string | null => {
  if (!email) return null;
  const normalized = email.trim().toLowerCase();
  return normalized.length > 0 ? normalized : null;
};

/**
 * Formate une date ISO en format court pour affichage (ex: "31 déc. 2024").
 * Le mois est abrégé (ex: "déc." au lieu de "12").
 *
 * @param iso - Date ISO
 * @returns Chaîne formatée (ex. "31 déc. 2024")
 */
export const formatDateShort = (iso: string): string =>
  new Date(iso).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

/**
 * Formate une date ISO en format long pour affichage détaillé (ex: "mercredi 31 décembre 2024, 14:30").
 *
 * @param iso - Date ISO
 * @returns Chaîne formatée avec jour de semaine, mois entier et heure
 */
export const formatDateLong = (iso: string): string =>
  new Date(iso).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

/**
 * Formate une date ISO pour affichage label (jour entier, mois entier, année sans heure).
 * Capitalise la première lettre (ex: "Mercredi 31 décembre 2024").
 *
 * @param iso - Date ISO
 * @returns Chaîne formatée et capitalisée
 */
export const formatDateLabelLong = (iso: string): string => {
  try {
    const date = new Date(iso);
    const formatted = date.toLocaleDateString("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  } catch {
    return "";
  }
};

/**
 * Convertit une date ISO en format datetime-local (pour input HTML).
 * Ex: "2024-12-31T14:30:00Z" -> "2024-12-31T14:30"
 *
 * @param iso - Date ISO
 * @returns Chaîne formatée pour datetime-local
 */
export const toDatetimeLocal = (iso: string): string => {
  const date = new Date(iso);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

/**
 * Calcule le dimanche midi suivant (ou ce dimanche midi si actuellement samedi 12h+).
 * Utilisé par le formulaire de location pour les dates par défaut.
 *
 * @param fromDate - Date de référence
 * @returns Date du dimanche midi
 */
export const nextSunday = (fromDate: Date): Date => {
  const d = new Date(fromDate);
  const day = d.getDay();
  const daysUntilSunday = day === 0 ? 7 : 7 - day;
  d.setDate(d.getDate() + daysUntilSunday);
  d.setHours(12, 0, 0, 0);
  return d;
};

/**
 * Calcule le prix automatique d'une location.
 * Prix = nombre de nuits × nombre de personnes × prix unitaire (5€/nuit/personne).
 *
 * @param startIso - Date de début en ISO
 * @param endIso - Date de fin en ISO
 * @param guestCount - Nombre de personnes
 * @returns Prix calculé en euros
 */
export const getAutoRentalPrice = (startIso: string, endIso: string, guestCount: number): number => {
  const nights = getDurationDays(startIso, endIso);
  // Doit rester identique à la fonction SQL `auto_rental_price`, que la RLS utilise pour
  // valider les demandes des profils restreints (ROADMAP FIN-01, test de parité).
  return nights * Math.max(guestCount, 1) * AUTO_RENTAL_PRICE_PER_NIGHT_PER_PERSON;
};

export const AUTO_RENTAL_PRICE_PER_NIGHT_PER_PERSON = 5;

/**
 * Récupère les dates effectives d'une location (réelles ou prévues selon le statut).
 * Si statut = "completed", utilise les dates réelles, sinon les dates prévues.
 *
 * @param values - Objet partiel de location
 * @returns Objet avec start et end dates (string | undefined)
 */
export const getEffectiveRentalDates = (
  values?: Partial<{
    status: string;
    startDate?: string;
    endDate?: string;
    actualStartDate?: string;
    actualEndDate?: string;
  }>
): { start: string | undefined; end: string | undefined } => {
  const v = values ?? {};
  if (v.status === "completed") {
    return {
      start: v.actualStartDate ?? v.startDate,
      end: v.actualEndDate ?? v.endDate,
    };
  }
  return {
    start: v.startDate,
    end: v.endDate,
  };
};

/**
 * Calcule le nombre de jours pour une location (utilise les dates réelles si présentes).
 * Prend le maximum de 0 (pas de durée négative).
 *
 * @param rental - Objet location
 * @returns Nombre de jours (>= 0)
 */
export const getDaysForRental = (rental: { actualStartDate?: string; actualEndDate?: string; startDate: string; endDate: string }): number => {
  const start = rental.actualStartDate ?? rental.startDate;
  const end = rental.actualEndDate ?? rental.endDate;
  const diff = (new Date(end).getTime() - new Date(start).getTime()) / (1000 * 60 * 60 * 24);
  return Math.max(0, diff);
};

const formatOffsetLabel = (label: string, diffMs: number): string | null => {
  if (diffMs === 0) return null;

  const sign = diffMs > 0 ? "+" : "-";
  const totalMinutes = Math.abs(Math.round(diffMs / (1000 * 60)));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  const parts: string[] = [];

  if (days > 0) {
    parts.push(`${days} ${days > 1 ? "jours" : "jour"}`);
  }
  if (hours > 0) {
    parts.push(`${hours} h`);
  }
  if (minutes > 0) {
    parts.push(`${minutes} min`);
  }

  if (parts.length === 0) {
    parts.push("moins d'une minute");
  }

  return `${label} ${sign}${parts.join(" ")}`;
};

export const getActualDateDiffLabel = (params: { startDate: string; endDate: string; actualStartDate?: string; actualEndDate?: string }): string => {
  const { startDate, endDate, actualStartDate, actualEndDate } = params;
  const actualStartOffsetMs = actualStartDate ? new Date(actualStartDate).getTime() - new Date(startDate).getTime() : 0;
  const actualEndOffsetMs = actualEndDate ? new Date(actualEndDate).getTime() - new Date(endDate).getTime() : 0;

  return [formatOffsetLabel("arrivée", actualStartOffsetMs), formatOffsetLabel("départ", actualEndOffsetMs)].filter(Boolean).join(" · ");
};

const formatCompactOffsetLabel = (prefix: string, diffMs: number): string | null => {
  if (diffMs === 0) return null;

  const sign = diffMs > 0 ? "+" : "-";
  const totalMinutes = Math.abs(Math.round(diffMs / (1000 * 60)));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  const parts: string[] = [];

  if (days > 0) {
    parts.push(`${days}j`);
  }
  if (hours > 0) {
    parts.push(`${hours}h`);
  }
  if (minutes > 0) {
    parts.push(`${minutes}min`);
  }

  if (parts.length === 0) {
    parts.push("<1min");
  }

  return `${prefix}${sign}${parts.join(" ")}`;
};

export const getActualDateDiffCompactLabel = (params: { startDate: string; endDate: string; actualStartDate?: string; actualEndDate?: string }): string => {
  const { startDate, endDate, actualStartDate, actualEndDate } = params;
  const actualStartOffsetMs = actualStartDate ? new Date(actualStartDate).getTime() - new Date(startDate).getTime() : 0;
  const actualEndOffsetMs = actualEndDate ? new Date(actualEndDate).getTime() - new Date(endDate).getTime() : 0;

  return [formatCompactOffsetLabel("A", actualStartOffsetMs), formatCompactOffsetLabel("D", actualEndOffsetMs)].filter(Boolean).join(" · ");
};
