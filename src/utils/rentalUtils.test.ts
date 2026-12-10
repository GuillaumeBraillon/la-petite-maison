import { describe, expect, it } from "vitest";
import { makeRental } from "../test/factories";
import { findRentalById, getAutoRentalPrice, getDurationDays, getEffectiveRentalDates } from "./rentalUtils";

describe("getDurationDays", () => {
  it("compte les nuits entre deux dates", () => {
    expect(getDurationDays("2026-07-05T10:00:00.000Z", "2026-07-12T10:00:00.000Z")).toBe(7);
  });

  it("garantit au moins une nuit", () => {
    expect(getDurationDays("2026-07-05T10:00:00.000Z", "2026-07-05T12:00:00.000Z")).toBe(1);
  });

  it("arrondit au jour le plus proche (changement d'heure)", () => {
    // Passage à l'heure d'été le 29/03/2026 : 6 jours et 23 h
    expect(getDurationDays("2026-03-26T11:00:00.000Z", "2026-04-02T10:00:00.000Z")).toBe(7);
  });
});

describe("getAutoRentalPrice", () => {
  it("vaut nuits × personnes × 5 €", () => {
    expect(getAutoRentalPrice("2026-07-05T10:00:00.000Z", "2026-07-12T10:00:00.000Z", 2)).toBe(70);
  });
});

describe("getEffectiveRentalDates", () => {
  const dates = {
    startDate: "2026-07-05T10:00:00.000Z",
    endDate: "2026-07-12T10:00:00.000Z",
    actualStartDate: "2026-07-06T10:00:00.000Z",
    actualEndDate: "2026-07-11T10:00:00.000Z",
  };

  it("utilise les dates réelles pour une location terminée", () => {
    expect(getEffectiveRentalDates({ ...dates, status: "completed" })).toEqual({ start: dates.actualStartDate, end: dates.actualEndDate });
  });

  it("utilise les dates prévues sinon", () => {
    expect(getEffectiveRentalDates({ ...dates, status: "confirmed" })).toEqual({ start: dates.startDate, end: dates.endDate });
  });

  it("retombe sur les dates prévues si les dates réelles manquent", () => {
    expect(getEffectiveRentalDates({ startDate: dates.startDate, endDate: dates.endDate, status: "completed" })).toEqual({
      start: dates.startDate,
      end: dates.endDate,
    });
  });
});

describe("findRentalById (ROADMAP DATA-02)", () => {
  const before = makeRental({ id: "r-1", status: "pending", isPaid: false });
  const after = makeRental({ id: "r-1", status: "confirmed", isPaid: true });

  it("renvoie la version à jour de la location après un rechargement", () => {
    expect(findRentalById([after], before.id)).toBe(after);
  });

  it("renvoie null si la location n'existe plus ou si l'id est vide", () => {
    expect(findRentalById([after], "r-2")).toBeNull();
    expect(findRentalById([after], null)).toBeNull();
    expect(findRentalById([after], undefined)).toBeNull();
  });
});
