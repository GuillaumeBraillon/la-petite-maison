import { describe, expect, it } from "vitest";
import { makeRental, makeTransaction } from "../test/factories";
import { getTransactionBudgetDates, splitRentalAmount } from "./rentalBudget";

const newYearStay = makeRental({ startDate: "2026-12-31T11:00:00Z", endDate: "2027-01-03T11:00:00Z", price: 60 });

describe("splitRentalAmount (ROADMAP FIN-07)", () => {
  it("répartit un séjour à cheval sur deux années au nombre de nuits", () => {
    expect(splitRentalAmount(newYearStay, 6000)).toEqual([
      { year: 2026, date: "2026-12-31", nights: 1, amountCents: 2000 },
      { year: 2027, date: "2027-01-01", nights: 2, amountCents: 4000 },
    ]);
  });

  it("redonne le montant exact malgré les arrondis", () => {
    const shares = splitRentalAmount(newYearStay, 1000);
    expect(shares.map((share) => share.amountCents)).toEqual([333, 667]);
  });

  it("ne coupe pas un séjour qui se termine le 1er janvier", () => {
    const stay = makeRental({ startDate: "2026-12-30T11:00:00Z", endDate: "2027-01-01T11:00:00Z" });
    expect(splitRentalAmount(stay, 4000)).toEqual([{ year: 2026, date: "2026-12-30", nights: 2, amountCents: 4000 }]);
  });

  it("raisonne en jours de Paris", () => {
    // 2026-12-31T23:30Z = 1er janvier 0 h 30 à Paris
    const stay = makeRental({ startDate: "2026-12-31T23:30:00Z", endDate: "2027-01-02T11:00:00Z" });
    expect(splitRentalAmount(stay, 1000).map((share) => share.year)).toEqual([2027]);
  });

  it("utilise les dates réelles d'un séjour terminé", () => {
    const stay = { ...newYearStay, status: "completed" as const, actualStartDate: "2026-12-30T11:00:00Z", actualEndDate: "2027-01-01T11:00:00Z" };
    expect(splitRentalAmount(stay, 1000).map((share) => share.year)).toEqual([2026]);
  });

  it("compte au moins une nuit, et ignore des dates invalides", () => {
    expect(splitRentalAmount(makeRental({ endDate: "2026-07-05T12:00:00Z" }), 500)).toHaveLength(1);
    expect(splitRentalAmount(makeRental({ startDate: "" }), 500)).toEqual([]);
  });
});

describe("getTransactionBudgetDates", () => {
  const payment = makeTransaction({ source: "rental", rentalId: newYearStay.id, transactionDate: "2027-02-10" });

  it("suit le séjour pour un paiement de location", () => {
    expect(getTransactionBudgetDates(payment, new Map([[newYearStay.id, newYearStay]]))).toEqual(["2026-12-31", "2027-01-01"]);
  });

  it("garde la date du mouvement si la location n'existe plus, ou pour une saisie manuelle", () => {
    expect(getTransactionBudgetDates(payment, new Map())).toEqual(["2027-02-10"]);
    expect(getTransactionBudgetDates(makeTransaction({ transactionDate: null }), new Map())).toEqual([]);
  });
});
