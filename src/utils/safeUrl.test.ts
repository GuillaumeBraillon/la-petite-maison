import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toSafeInternalUrl } from "./safeUrl";

describe("toSafeInternalUrl (ROADMAP SEC-02)", () => {
  beforeEach(() => {
    vi.stubGlobal("window", { location: { origin: "https://maison.example" } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("garde un chemin interne avec ses paramètres", () => {
    expect(toSafeInternalUrl("/?view=rentals&status=pending")).toBe("/?view=rentals&status=pending");
    expect(toSafeInternalUrl("/presentation#photos")).toBe("/presentation#photos");
  });

  it.each([
    ["javascript:alert(1)"],
    [" javascript:alert(1)"],
    ["data:text/html,<script>alert(1)</script>"],
    ["https://evil.example/"],
    ["https://maison.example/x"],
    ["//evil.example"],
    ["/\\evil.example"],
    ["/\t/evil.example"],
  ])("rejette %j", (url) => {
    expect(toSafeInternalUrl(url)).toBeUndefined();
  });

  it("ignore les valeurs vides", () => {
    expect(toSafeInternalUrl(undefined)).toBeUndefined();
    expect(toSafeInternalUrl(null)).toBeUndefined();
    expect(toSafeInternalUrl("")).toBeUndefined();
  });
});
