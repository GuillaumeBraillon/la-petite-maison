import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchSchoolVacations, resetSchoolVacationsCacheForTests, toVacationDates } from "./schoolHolidaysService";

const record = { description: "Vacances de Noël", start_date: "2026-12-18T23:00:00+00:00", end_date: "2027-01-03T23:00:00+00:00" };

describe("fetchSchoolVacations (ROADMAP PERF-01)", () => {
  const storage = new Map<string, string>();
  const fetchMock = vi.fn();

  beforeEach(() => {
    storage.clear();
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ results: [record, record] }) });
    resetSchoolVacationsCacheForTests();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("charge en une requête et dédoublonne", async () => {
    await expect(fetchSchoolVacations()).resolves.toEqual([{ label: "Vacances de Noël", startDate: "2026-12-19", endDate: "2027-01-03" }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("partage le chargement en cours entre deux appels simultanés", async () => {
    await Promise.all([fetchSchoolVacations(), fetchSchoolVacations()]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("réutilise le cache local d'une session précédente", async () => {
    await fetchSchoolVacations();
    resetSchoolVacationsCacheForTests();
    await fetchSchoolVacations();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("recharge quand le cache local a plus de 7 jours", async () => {
    storage.set("school_vacations_zone_a_v2", JSON.stringify({ savedAt: Date.now() - 8 * 24 * 60 * 60 * 1000, vacations: [] }));
    await fetchSchoolVacations();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("toVacationDates", () => {
  it("commence le samedi et finit la veille de la reprise (heure d'été)", () => {
    // Toussaint 2025 : samedi 18/10 → reprise lundi 03/11
    expect(toVacationDates("2025-10-17T22:00:00+00:00", "2025-11-02T23:00:00+00:00")).toEqual({ startDate: "2025-10-18", endDate: "2025-11-02" });
  });

  it("commence le samedi et finit la veille de la reprise (heure d'hiver)", () => {
    // Noël 2025 : samedi 20/12 → reprise lundi 05/01
    expect(toVacationDates("2025-12-19T23:00:00+00:00", "2026-01-04T23:00:00+00:00")).toEqual({ startDate: "2025-12-20", endDate: "2026-01-04" });
  });

  it("garde un seul jour quand début et fin sont identiques", () => {
    expect(toVacationDates("2028-07-03T22:00:00+00:00", "2028-07-03T22:00:00+00:00")).toEqual({ startDate: "2028-07-04", endDate: "2028-07-04" });
  });
});
