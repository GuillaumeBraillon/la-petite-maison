// ============================================================
// schoolHolidaysService.ts — Vacances scolaires Zone A via data.gouv.fr
// ============================================================

import { toParisDateString } from "../utils/parisDate";

export interface SchoolVacation {
  label: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}

interface ApiRecord {
  description: string;
  start_date: string;
  end_date: string;
}

// ROADMAP PERF-01 : l'API renvoie une ligne par académie (600 lignes, 6 requêtes en série).
// `group_by` les dédoublonne côté serveur : une seule requête d'environ 75 lignes.
const BASE_URL =
  "https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-calendrier-scolaire/records" +
  "?select=description,start_date,end_date&group_by=description,start_date,end_date" +
  "&where=zones%20like%20%22%25Zone%20A%25%22&order_by=start_date&limit=100";
const PAGE_SIZE = 100;
const MAX_PAGES = 10;

// v2 : dates corrigées (le cache v1 contenait des débuts décalés d'un jour).
const STORAGE_KEY = "school_vacations_zone_a_v2";
const STORAGE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface StoredVacations {
  savedAt: number;
  vacations: SchoolVacation[];
}

// Cache mémoire pour la session, et promesse partagée : deux composants qui
// demandent les vacances en même temps ne lancent qu'un seul chargement.
let cache: SchoolVacation[] | null = null;
let inFlight: Promise<SchoolVacation[]> | null = null;

const previousDay = (date: string): string => {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10);
};

/**
 * L'API donne des minuits à l'heure de Paris, exprimés en UTC : `start_date` est le
 * premier jour de vacances (« 2025-10-17T22:00Z » = samedi 18/10) et `end_date` le jour
 * de la reprise (« 2025-11-02T23:00Z » = lundi 03/11). Couper la chaîne à 10 caractères
 * affichait le vendredi comme premier jour. On garde : du premier jour à la veille de la reprise.
 */
export const toVacationDates = (startIso: string, endIso: string): { startDate: string; endDate: string } | null => {
  const startDate = toParisDateString(startIso);
  const resumeDate = toParisDateString(endIso);
  if (!startDate || !resumeDate) return null;
  const endDate = previousDay(resumeDate);
  return { startDate, endDate: endDate < startDate ? startDate : endDate };
};

const readStoredVacations = (now: number): SchoolVacation[] | null => {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw) as StoredVacations;
    if (!Array.isArray(stored.vacations) || now - stored.savedAt > STORAGE_TTL_MS) return null;
    return stored.vacations;
  } catch {
    return null;
  }
};

const writeStoredVacations = (vacations: SchoolVacation[], now: number): void => {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify({ savedAt: now, vacations } satisfies StoredVacations));
  } catch {
    // Stockage plein ou indisponible : le cache mémoire suffit.
  }
};

const fetchPage = async (offset: number): Promise<ApiRecord[]> => {
  const response = await fetch(`${BASE_URL}&offset=${offset}`);
  if (!response.ok) throw new Error(`school-holidays API: ${response.status}`);
  const body = (await response.json()) as { results: ApiRecord[] };
  return body.results;
};

const loadVacations = async (): Promise<SchoolVacation[]> => {
  const records: ApiRecord[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const results = await fetchPage(page * PAGE_SIZE);
    records.push(...results);
    if (results.length < PAGE_SIZE) break;
  }

  // Dédoublonnage de sécurité (description + dates), au cas où le regroupement changerait.
  const seen = new Set<string>();
  return records
    .flatMap((record) => {
      const dates = toVacationDates(record.start_date, record.end_date);
      return dates ? [{ label: record.description, ...dates }] : [];
    })
    .filter((vacation) => {
      const key = `${vacation.label}_${vacation.startDate}_${vacation.endDate}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
};

export const fetchSchoolVacations = async (): Promise<SchoolVacation[]> => {
  if (cache) return cache;

  const now = Date.now();
  const stored = readStoredVacations(now);
  if (stored) {
    cache = stored;
    return stored;
  }

  if (!inFlight) {
    inFlight = loadVacations()
      .then((vacations) => {
        cache = vacations;
        writeStoredVacations(vacations, now);
        return vacations;
      })
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
};

/** Réservé aux tests : vide les caches du module. */
export const resetSchoolVacationsCacheForTests = (): void => {
  cache = null;
  inFlight = null;
};
