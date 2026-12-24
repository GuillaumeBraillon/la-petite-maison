import { describe, expect, it } from "vitest";
import { makeRental, makeSchedule, makeTransaction } from "../test/factories";
import {
  calculateFinancialSummary,
  calculateRentalBudget,
  calculateYearlyBreakdown,
  fromCents,
  getExpectedContributions,
  getLatestReceivedDueDates,
  getProjectedRentals,
  toCents,
  isInPeriod,
} from "./financialCalculations";

describe("toCents / fromCents", () => {
  it("évite les erreurs d'arrondi des flottants", () => {
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents(19.99)).toBe(1999);
    expect(fromCents(1999)).toBe(19.99);
  });
});

describe("getLatestReceivedDueDates", () => {
  it("garde la dernière échéance payée de chaque échéancier, sans les versements annulés", () => {
    const latest = getLatestReceivedDueDates([
      makeTransaction({ id: "a", contributionScheduleId: "s1", contributionDueDate: "2026-02-05" }),
      makeTransaction({ id: "b", contributionScheduleId: "s1", contributionDueDate: "2026-05-05" }),
      makeTransaction({ id: "c", contributionScheduleId: "s1", contributionDueDate: "2026-09-05", voidedAt: "2026-09-10" }),
      makeTransaction({ id: "d", contributionScheduleId: "s2", contributionDueDate: "2026-01-05" }),
      makeTransaction({ id: "e" }),
    ]);
    expect(Object.fromEntries(latest)).toEqual({ s1: "2026-05-05", s2: "2026-01-05" });
  });
});

describe("getExpectedContributions", () => {
  it("génère une échéance par mois, au jour prévu", () => {
    const occurrences = getExpectedContributions([makeSchedule()], [], 2026);
    expect(occurrences).toHaveLength(12);
    expect(occurrences[0].dueDate).toBe("2026-01-05");
  });

  it("ramène le jour de paiement au dernier jour d'un mois court", () => {
    const occurrences = getExpectedContributions([makeSchedule({ paymentDay: 31 })], [], 2026, 2);
    expect(occurrences.map((o) => o.dueDate)).toEqual(["2026-02-28"]);
  });

  it("espace les échéances trimestrielles de 3 mois", () => {
    const occurrences = getExpectedContributions([makeSchedule({ frequency: "quarterly" })], [], 2026);
    expect(occurrences.map((o) => o.dueDate)).toEqual(["2026-01-05", "2026-04-05", "2026-07-05", "2026-10-05"]);
  });

  it("rattache un versement reçu à son échéance, sauf s'il est annulé", () => {
    const received = makeTransaction({ contributionScheduleId: "schedule-1", contributionDueDate: "2026-03-05" });
    const voided = makeTransaction({ id: "tx-2", contributionScheduleId: "schedule-1", contributionDueDate: "2026-04-05", voidedAt: "2026-04-10" });
    const [march, april] = getExpectedContributions([makeSchedule()], [received, voided], 2026).filter((o) => o.dueDate >= "2026-03-01");
    expect(march.receivedTransaction?.id).toBe("tx-1");
    expect(april.receivedTransaction).toBeUndefined();
  });

  it("arrête un échéancier désactivé à sa date de désactivation", () => {
    const occurrences = getExpectedContributions([makeSchedule({ isActive: false, deactivatedAt: "2026-03-10" })], [], 2026);
    expect(occurrences.map((o) => o.dueDate)).toEqual(["2026-01-05", "2026-02-05", "2026-03-05"]);
  });
});

describe("getProjectedRentals", () => {
  it("projette le tarif des locations confirmées non payées", () => {
    const projected = getProjectedRentals([makeRental({ price: 70 })], 2026, 7);
    expect(projected.map((p) => p.amountCents)).toEqual([7000]);
  });

  it("ignore les locations payées, en attente ou refusées", () => {
    const rentals = [makeRental({ isPaid: true }), makeRental({ status: "pending" }), makeRental({ status: "rejected" })];
    expect(getProjectedRentals(rentals, 2026, 7)).toEqual([]);
  });

  it("utilise le total final d'une location terminée", () => {
    const projected = getProjectedRentals([makeRental({ status: "completed", price: 70, electricityCost: 12.5, totalPrice: 82.5 })], 2026, 7);
    expect(projected[0].amountCents).toBe(8250);
  });

  it("reprend tarif + électricité si le total final manque (ROADMAP DATA-01)", () => {
    const projected = getProjectedRentals([makeRental({ status: "completed", price: 70, electricityCost: 12.5 })], 2026, 7);
    expect(projected[0].amountCents).toBe(8250);
  });

  it("garde une location gratuite à 0 €", () => {
    const projected = getProjectedRentals([makeRental({ status: "completed", price: 0 })], 2026, 7);
    expect(projected[0].amountCents).toBe(0);
  });
});

describe("calculateFinancialSummary", () => {
  const transactions = [
    makeTransaction({ id: "rent", amount: 70, source: "rental", transactionDate: "2026-03-10" }),
    makeTransaction({ id: "gift", amount: 20, transactionDate: "2026-03-12" }),
    makeTransaction({ id: "expense", type: "expense", amount: 30.5, transactionDate: "2026-03-20" }),
    makeTransaction({ id: "voided", amount: 999, transactionDate: "2026-03-21", voidedAt: "2026-03-22" }),
    makeTransaction({ id: "previous", amount: 100, transactionDate: "2026-02-01" }),
    makeTransaction({ id: "undated", amount: 500, transactionDate: null }),
  ];

  it("calcule les totaux du mois en ignorant les transactions annulées ou sans date", () => {
    const summary = calculateFinancialSummary(transactions, [], [], 2026, 3);
    expect(summary).toMatchObject({ incomeCents: 9000, rentalIncomeCents: 7000, otherIncomeCents: 2000, expenseCents: 3050, balanceCents: 5950 });
  });

  it("calcule le solde cumulé jusqu'à la fin de la période", () => {
    expect(calculateFinancialSummary(transactions, [], [], 2026, 3).cumulativeBalanceCents).toBe(15950);
    expect(calculateFinancialSummary(transactions, [], [], 2026, 2).cumulativeBalanceCents).toBe(10000);
  });
});

describe("isInPeriod (ROADMAP FIN-06)", () => {
  it("range un séjour qui commence le 1er à 0 h 30 (heure de Paris) dans le bon mois", () => {
    // 2026-07-31T22:30Z = 1er août 0 h 30 à Paris
    expect(isInPeriod("2026-07-31T22:30:00+00:00", 2026, 8)).toBe(true);
    expect(isInPeriod("2026-07-31T22:30:00+00:00", 2026, 7)).toBe(false);
  });

  it("range le passage à la nouvelle année à Paris", () => {
    expect(isInPeriod("2026-12-31T23:30:00Z", 2027)).toBe(true);
    expect(isInPeriod("2026-12-31T23:30:00Z", 2026)).toBe(false);
  });

  it("accepte une date seule (transactions)", () => {
    expect(isInPeriod("2026-03-15", 2026, 3)).toBe(true);
    expect(isInPeriod("2026-03-15", 2026, 4)).toBe(false);
  });
});

describe("récapitulatif annuel (ROADMAP FIN-02)", () => {
  it("les colonnes réelles s'additionnent au solde, même pour un versement encaissé hors du mois de son échéance", () => {
    const schedule = makeSchedule({ id: "s-1", amount: 50, paymentDay: 5 });
    const transactions = [
      makeTransaction({ id: "rent", amount: 70, source: "rental", transactionDate: "2026-03-10" }),
      // échéance du 05/02, encaissée le 03/03
      makeTransaction({ id: "late", amount: 50, transactionDate: "2026-03-03", contributionScheduleId: "s-1", contributionDueDate: "2026-02-05" }),
      makeTransaction({ id: "gift", amount: 20, transactionDate: "2026-03-12" }),
      makeTransaction({ id: "expense", type: "expense", amount: 30.5, transactionDate: "2026-03-20" }),
    ];
    const march = calculateYearlyBreakdown(transactions, [schedule], [], 2026)[2];
    expect(march.contributionIncomeCents).toBe(5000);
    expect(march.rentalIncomeCents + march.contributionIncomeCents + march.otherIncomeCents - march.expenseCents).toBe(march.balanceCents);
    // Le suivi attendu / reçu reste rattaché à l'échéance (février)
    expect(calculateYearlyBreakdown(transactions, [schedule], [], 2026)[1].receivedContributionCents).toBe(5000);
  });
});

describe("budget des locations (ROADMAP FIN-07)", () => {
  const stay = makeRental({ startDate: "2026-12-31T11:00:00Z", endDate: "2027-01-03T11:00:00Z", price: 60 });
  const paidStay = { ...stay, isPaid: true };
  const payment = makeTransaction({ source: "rental", rentalId: stay.id, rentalComponent: "rent", amount: 60, transactionDate: "2027-02-10" });

  it("partage le montant attendu entre les deux années", () => {
    expect(getProjectedRentals([stay], 2026)).toMatchObject([{ amountCents: 2000, split: { year: 2026, nights: 1, totalNights: 3, totalCents: 6000 } }]);
    expect(getProjectedRentals([stay], 2027, 1)).toMatchObject([{ amountCents: 4000, split: { year: 2027, nights: 2 } }]);
    expect(getProjectedRentals([stay], 2027, 2)).toEqual([]);
  });

  it("partage le montant reçu selon le séjour, quelle que soit la date du paiement", () => {
    const summary2026 = calculateFinancialSummary([payment], [], [paidStay], 2026);
    const summary2027 = calculateFinancialSummary([payment], [], [paidStay], 2027);
    expect(summary2026).toMatchObject({ rentalIncomeCents: 2000, balanceCents: 2000, cumulativeBalanceCents: 2000 });
    expect(summary2027).toMatchObject({ rentalIncomeCents: 4000, balanceCents: 4000, cumulativeBalanceCents: 6000 });
  });

  it("place les parts en décembre et en janvier dans le récapitulatif", () => {
    expect(calculateYearlyBreakdown([payment], [], [paidStay], 2026)[11].rentalIncomeCents).toBe(2000);
    expect(calculateYearlyBreakdown([payment], [], [paidStay], 2027).map((m) => m.rentalIncomeCents)).toEqual([4000, ...Array<number>(11).fill(0)]);
  });

  it("compte un séjour de décembre payé en janvier sur l'année du séjour", () => {
    const december = makeRental({ isPaid: true, startDate: "2026-12-10T11:00:00Z", endDate: "2026-12-12T11:00:00Z" });
    expect(calculateFinancialSummary([payment], [], [december], 2026).rentalIncomeCents).toBe(6000);
    expect(calculateFinancialSummary([payment], [], [december], 2027).rentalIncomeCents).toBe(0);
  });

  it("garde la date du paiement si la location a été supprimée", () => {
    expect(calculateFinancialSummary([payment], [], [], 2027, 2).rentalIncomeCents).toBe(6000);
  });
});

describe("calculateRentalBudget", () => {
  const rentals = [
    makeRental({ id: "a", status: "completed", price: 105, electricityCost: 13, totalPrice: 148, isPaid: true }),
    makeRental({ id: "b", price: 60, startDate: "2026-12-31T11:00:00Z", endDate: "2027-01-03T11:00:00Z" }),
    makeRental({ id: "c", status: "pending", price: 500 }),
  ];

  it("additionne les montants dus de l'année, écarts de tarif inclus dans la part location", () => {
    expect(calculateRentalBudget(rentals, 2026)).toEqual({ rentCents: 15500, electricityCents: 1300, totalCents: 16800 });
  });

  it("reprend la part d'un séjour commencé l'année précédente", () => {
    expect(calculateRentalBudget(rentals, 2027).totalCents).toBe(4000);
  });
});
