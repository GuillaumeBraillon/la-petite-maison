import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { importWithReload } from "./importWithReload";

describe("importWithReload (ROADMAP FE-04)", () => {
  const storage = new Map<string, string>();
  const reload = vi.fn();

  beforeEach(() => {
    storage.clear();
    reload.mockClear();
    vi.stubGlobal("window", {
      location: { reload },
      sessionStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renvoie le module quand le chargement réussit", async () => {
    await expect(importWithReload(async () => ({ ok: true }))).resolves.toEqual({ ok: true });
    expect(reload).not.toHaveBeenCalled();
  });

  it("recharge la page une fois quand le fichier n'existe plus", async () => {
    void importWithReload(() => Promise.reject(new Error("Failed to fetch dynamically imported module")));
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });

  it("laisse remonter l'erreur si elle se répète juste après un rechargement", async () => {
    storage.set("chunk_reload_at", String(Date.now()));
    await expect(importWithReload(() => Promise.reject(new Error("404")))).rejects.toThrow("404");
    expect(reload).not.toHaveBeenCalled();
  });
});
