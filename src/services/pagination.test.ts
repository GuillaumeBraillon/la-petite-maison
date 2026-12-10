import { describe, expect, it, vi } from "vitest";
import { fetchAllPages } from "./pagination";

const makeFetcher = (total: number) =>
  vi.fn(async (from: number, to: number) => ({
    data: Array.from({ length: Math.max(0, Math.min(to, total - 1) - from + 1) }, (_, index) => from + index),
    error: null,
  }));

describe("fetchAllPages", () => {
  it("lit toutes les pages jusqu'à une page incomplète", async () => {
    const fetcher = makeFetcher(25);
    const rows = await fetchAllPages(fetcher, 10);
    expect(rows).toEqual(Array.from({ length: 25 }, (_, index) => index));
    expect(fetcher.mock.calls).toEqual([
      [0, 9],
      [10, 19],
      [20, 29],
    ]);
  });

  it("fait une page de plus quand le total tombe juste", async () => {
    const fetcher = makeFetcher(20);
    expect(await fetchAllPages(fetcher, 10)).toHaveLength(20);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("renvoie l'erreur de la page en échec", async () => {
    const error = new Error("boom");
    await expect(fetchAllPages(async () => ({ data: null, error }), 10)).rejects.toBe(error);
  });
});
