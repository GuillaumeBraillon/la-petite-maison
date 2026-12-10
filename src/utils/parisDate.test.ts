import { describe, expect, it } from "vitest";
import { toParisDateString } from "./parisDate";

describe("toParisDateString (ROADMAP FIN-06)", () => {
  it("rend une date seule telle quelle", () => {
    expect(toParisDateString("2026-08-01")).toBe("2026-08-01");
  });

  it("ramène un horodatage UTC au jour de Paris (été, UTC+2)", () => {
    expect(toParisDateString("2026-07-31T22:30:00Z")).toBe("2026-08-01");
    expect(toParisDateString("2026-07-31T22:30:00+00:00")).toBe("2026-08-01");
  });

  it("ramène un horodatage UTC au jour de Paris (hiver, UTC+1)", () => {
    expect(toParisDateString("2026-12-31T23:30:00Z")).toBe("2027-01-01");
    expect(toParisDateString("2026-12-31T22:30:00Z")).toBe("2026-12-31");
  });

  it("refuse une valeur invalide", () => {
    expect(toParisDateString("pas une date")).toBeNull();
  });
});
