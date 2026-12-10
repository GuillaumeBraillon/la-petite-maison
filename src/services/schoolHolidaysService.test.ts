import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchSchoolVacations, resetSchoolVacationsCacheForTests } from "./schoolHolidaysService";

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
    await expect(fetchSchoolVacations()).resolves.toEqual([{ label: "Vacances de Noël", startDate: "2026-12-18", endDate: "2027-01-03" }]);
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
    storage.set("school_vacations_zone_a_v1", JSON.stringify({ savedAt: Date.now() - 8 * 24 * 60 * 60 * 1000, vacations: [] }));
    await fetchSchoolVacations();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
