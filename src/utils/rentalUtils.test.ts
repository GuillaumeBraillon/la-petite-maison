import { describe, expect, it } from "vitest";
import { makeRental } from "../test/factories";
import {
  buildPaymentNotes,
  buildRentalChanges,
  computeRentalTotal,
  getRentalAmountDue,
  getRentalYear,
  getRentalYearOptions,
  getRentalTenantNames,
  findOverlappingRentals,
  findRentalById,
  getActualDateDiffCompactLabel,
  getActualDateDiffLabel,
  getAutoRentalPrice,
  getDaysForRental,
  getDurationDays,
  getEffectiveRentalDates,
  hasActualDatesChanged,
  requiresRevalidation,
  sortRentalsMostRecentFirst,
} from "./rentalUtils";

describe("getDurationDays", () => {
  it("compte les nuits entre deux dates", () => {
    expect(getDurationDays("2026-07-05T10:00:00.000Z", "2026-07-12T10:00:00.000Z")).toBe(7);
  });

  it("garantit au moins une nuit", () => {
    expect(getDurationDays("2026-07-05T10:00:00.000Z", "2026-07-05T12:00:00.000Z")).toBe(1);
  });

  it("compte les nuits malgré le changement d'heure", () => {
    // Passage à l'heure d'été le 29/03/2026 : 6 jours et 23 h
    expect(getDurationDays("2026-03-26T11:00:00.000Z", "2026-04-02T10:00:00.000Z")).toBe(7);
  });

  it("ignore l'heure : seuls les jours (heure de Paris) comptent", () => {
    // Vendredi 8 h → dimanche 22 h (Paris, heure d'été) : 62 h, mais 2 nuits
    expect(getDurationDays("2026-07-03T06:00:00.000Z", "2026-07-05T20:00:00.000Z")).toBe(2);
    // Une minute de plus au départ ne change rien
    expect(getDurationDays("2026-01-01T11:00:00.000Z", "2026-01-04T11:01:00.000Z")).toBe(3);
    // 23 h 30 à Paris le 4 janvier = 22 h 30 UTC : toujours le 4 janvier
    expect(getDurationDays("2026-01-01T11:00:00.000Z", "2026-01-04T22:30:00.000Z")).toBe(3);
  });
});

describe("dates réelles comparées au jour", () => {
  const planned = { startDate: "2026-01-01T11:00:00.000Z", endDate: "2026-01-04T11:00:00.000Z" };

  it("ignore un écart de quelques minutes ou heures le même jour", () => {
    const actual = { ...planned, actualStartDate: "2026-01-01T15:30:00.000Z", actualEndDate: "2026-01-04T11:01:00.000Z" };
    expect(hasActualDatesChanged(actual)).toBe(false);
    expect(getActualDateDiffCompactLabel(actual)).toBe("");
    expect(getActualDateDiffLabel(actual)).toBe("");
  });

  it("signale un jour d'arrivée ou de départ différent", () => {
    const actual = { ...planned, actualStartDate: "2026-01-02T10:00:00.000Z", actualEndDate: "2026-01-06T09:00:00.000Z" };
    expect(hasActualDatesChanged(actual)).toBe(true);
    expect(getActualDateDiffCompactLabel(actual)).toBe("A+1j · D+2j");
    expect(getActualDateDiffLabel(actual)).toBe("arrivée +1 jour · départ +2 jours");
  });

  it("signale un départ anticipé", () => {
    const actual = { ...planned, actualStartDate: planned.startDate, actualEndDate: "2026-01-03T11:00:00.000Z" };
    expect(getActualDateDiffCompactLabel(actual)).toBe("D-1j");
    expect(getDaysForRental(actual)).toBe(2);
  });

  it("ne signale rien sans dates réelles", () => {
    expect(hasActualDatesChanged(planned)).toBe(false);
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

describe("findOverlappingRentals (ROADMAP DATA-09, décision D1)", () => {
  // Semaine du dimanche 5 juillet midi au dimanche 12 juillet midi (heure de Paris)
  const week = makeRental({ id: "week", startDate: "2026-07-05T10:00:00.000Z", endDate: "2026-07-12T10:00:00.000Z", status: "confirmed" });

  it("signale une location qui chevauche les dates proposées", () => {
    const result = findOverlappingRentals([week], { startDate: "2026-07-10T10:00:00.000Z", endDate: "2026-07-14T10:00:00.000Z" });
    expect(result.map((r) => r.id)).toEqual(["week"]);
  });

  it("accepte deux séjours qui se suivent (fin = début)", () => {
    expect(findOverlappingRentals([week], { startDate: "2026-07-12T10:00:00.000Z", endDate: "2026-07-19T10:00:00.000Z" })).toEqual([]);
  });

  it("compare des instants même si les formats de date diffèrent", () => {
    expect(findOverlappingRentals([week], { startDate: "2026-07-12T12:00:00+02:00", endDate: "2026-07-19T12:00:00+02:00" })).toEqual([]);
  });

  it("ignore la location en cours de modification", () => {
    expect(findOverlappingRentals([week], { id: "week", startDate: week.startDate, endDate: week.endDate })).toEqual([]);
  });

  it("ignore les locations refusées ou terminées, mais garde celles en attente", () => {
    const rentals = [
      { ...week, id: "rejected", status: "rejected" as const },
      { ...week, id: "completed", status: "completed" as const },
      { ...week, id: "pending", status: "pending" as const },
    ];
    expect(findOverlappingRentals(rentals, { startDate: week.startDate, endDate: week.endDate }).map((r) => r.id)).toEqual(["pending"]);
  });

  it("ne signale rien pour des dates invalides", () => {
    expect(findOverlappingRentals([week], { startDate: week.endDate, endDate: week.startDate })).toEqual([]);
  });
});

describe("requiresRevalidation (ROADMAP DATA-10, décision D2)", () => {
  const confirmed = makeRental({ status: "confirmed", startDate: "2026-07-05T10:00:00.000Z", endDate: "2026-07-12T10:00:00.000Z" });

  it("demande une revalidation si une location confirmée change de dates", () => {
    expect(requiresRevalidation(confirmed, { startDate: "2026-07-06T10:00:00.000Z", endDate: confirmed.endDate })).toBe(true);
    expect(requiresRevalidation(confirmed, { startDate: confirmed.startDate, endDate: "2026-07-13T10:00:00.000Z" })).toBe(true);
  });

  it("ne demande rien si les dates sont identiques, même écrites autrement", () => {
    expect(requiresRevalidation(confirmed, { startDate: "2026-07-05T12:00:00+02:00", endDate: "2026-07-12T12:00:00+02:00" })).toBe(false);
  });

  it("ne concerne que les locations confirmées", () => {
    const pending = { ...confirmed, status: "pending" as const };
    expect(requiresRevalidation(pending, { startDate: "2026-07-06T10:00:00.000Z", endDate: confirmed.endDate })).toBe(false);
  });
});

describe("buildRentalChanges (ROADMAP DATA-07)", () => {
  const previous = makeRental({
    startDate: "2026-07-05T10:00:00+00:00",
    endDate: "2026-07-12T10:00:00+00:00",
    notes: "Clés chez la voisine",
    isPaid: false,
  });

  it("ne renvoie rien si rien n'a changé, même si les dates sont formatées autrement", () => {
    expect(buildRentalChanges(previous, { ...previous, startDate: "2026-07-05T10:00:00.000Z", endDate: "2026-07-12T10:00:00.000Z" })).toEqual({});
  });

  it("n'envoie jamais le paiement, pour ne pas écraser un paiement saisi entre-temps", () => {
    const changes = buildRentalChanges(previous, { ...previous, isPaid: true, guestCount: 6 });
    expect(changes).toEqual({ guestCount: 6 });
    expect("isPaid" in changes).toBe(false);
  });

  it("garde un champ vidé, avec undefined, pour qu'il soit effacé en base", () => {
    const changes = buildRentalChanges(previous, { notes: undefined });
    expect("notes" in changes).toBe(true);
    expect(changes.notes).toBeUndefined();
  });

  it("considère null (base) et undefined (formulaire) comme identiques", () => {
    const withNull = makeRental({ subMemberId: null as unknown as undefined });
    expect(buildRentalChanges(withNull, { subMemberId: undefined })).toEqual({});
  });

  it("ignore les champs absents (mise à jour partielle)", () => {
    expect(buildRentalChanges(previous, { price: previous.price + 50 })).toEqual({ price: previous.price + 50 });
  });
});

describe("computeRentalTotal (ROADMAP FIN-06)", () => {
  it("arrondit au centime l'addition tarif + électricité", () => {
    expect(computeRentalTotal(70.1, 12.2)).toBe(82.3);
    expect(computeRentalTotal(0.1, 0.2)).toBe(0.3);
  });

  it("traite l'électricité absente comme 0", () => {
    expect(computeRentalTotal(70)).toBe(70);
    expect(computeRentalTotal(70, null)).toBe(70);
  });
});

describe("getRentalAmountDue (ROADMAP FIN-01)", () => {
  it("prend le total final s'il est saisi", () => {
    expect(getRentalAmountDue({ price: 70, electricityCost: 12, totalPrice: 75 })).toBe(75);
  });

  it("reprend tarif + électricité sans total final, comme le trigger SQL", () => {
    expect(getRentalAmountDue({ price: 70, electricityCost: 12.5 })).toBe(82.5);
  });

  it("garde une location gratuite à 0 €", () => {
    expect(getRentalAmountDue({ price: 0 })).toBe(0);
  });
});

describe("getAutoRentalPrice = auto_rental_price SQL (ROADMAP FIN-01)", () => {
  // Réplique de la fonction SQL (migration 20261210220000) :
  // greatest(1, date_paris(fin) - date_paris(début)) * greatest(personnes, 1) * 5
  const parisDay = (iso: string): number => {
    const [year, month, day] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date(iso)).split("-").map(Number);
    return Date.UTC(year, month - 1, day) / 86_400_000;
  };
  const sqlAutoRentalPrice = (startIso: string, endIso: string, guests: number): number =>
    Math.max(1, parisDay(endIso) - parisDay(startIso)) * Math.max(guests, 1) * 5;

  const cases: [string, string, number, number][] = [
    ["2026-07-05T10:00:00.000Z", "2026-07-12T10:00:00.000Z", 2, 70], // semaine d'été
    ["2026-03-22T11:00:00.000Z", "2026-03-29T10:00:00.000Z", 4, 140], // passage à l'heure d'été
    ["2026-10-18T10:00:00.000Z", "2026-10-25T11:00:00.000Z", 3, 105], // passage à l'heure d'hiver
    ["2026-07-05T10:00:00.000Z", "2026-07-05T18:00:00.000Z", 1, 5], // moins d'une nuit
    ["2026-07-05T10:00:00.000Z", "2026-07-06T20:00:00.000Z", 2, 10], // 1 nuit, même avec un départ à 22 h
    ["2026-07-03T06:00:00.000Z", "2026-07-05T20:00:00.000Z", 1, 10], // vendredi 8 h → dimanche 22 h : 2 nuits
    ["2026-12-31T22:30:00.000Z", "2027-01-01T22:30:00.000Z", 1, 5], // 31/12 23 h 30 → 01/01 23 h 30 à Paris : 1 nuit
    ["2026-07-05T10:00:00.000Z", "2026-07-12T10:00:00.000Z", 0, 35], // 0 personne
  ];

  it.each(cases)("du %s au %s pour %i personne(s) : %i €", (start, end, guests, expected) => {
    expect(getAutoRentalPrice(start, end, guests)).toBe(expected);
    expect(getAutoRentalPrice(start, end, guests)).toBe(sqlAutoRentalPrice(start, end, guests));
  });
});

describe("getRentalTenantNames", () => {
  const members = [
    { id: "owner-1", label: "", firstName: "Marie", lastName: "Dupont" },
    { id: "sub-1", label: "Jean", firstName: "Jean", lastName: "Martin" },
  ];

  it("donne le membre qui loue puis son propriétaire", () => {
    expect(getRentalTenantNames({ ownerId: "owner-1", subMemberId: "sub-1" }, members)).toEqual({ tenantName: "Jean", ownerName: "Marie Dupont" });
  });

  it("donne seulement le propriétaire quand il loue lui-même", () => {
    expect(getRentalTenantNames({ ownerId: "owner-1" }, members)).toEqual({ tenantName: "Marie Dupont" });
  });
});

describe("filtre par année et tri de la page Locations", () => {
  it("prend l'année du début à l'heure de Paris", () => {
    // 31/12/2026 à 23 h 30 UTC = 1er janvier 2027 à Paris
    expect(getRentalYear({ startDate: "2026-12-31T23:30:00.000Z" })).toBe(2027);
    expect(getRentalYear({ startDate: "2026-07-05T10:00:00.000Z" })).toBe(2026);
  });

  it("propose l'année en cours et celles des locations, de la plus récente à la plus ancienne", () => {
    const rentals = [{ startDate: "2024-08-01T10:00:00.000Z" }, { startDate: "2027-02-01T10:00:00.000Z" }, { startDate: "2024-09-01T10:00:00.000Z" }];
    expect(getRentalYearOptions(rentals, 2026)).toEqual([2027, 2026, 2024]);
    expect(getRentalYearOptions([], 2026)).toEqual([2026]);
  });

  it("trie les plus récentes en premier sans modifier la liste d'origine", () => {
    const rentals = [
      { id: "a", startDate: "2026-01-01T10:00:00.000Z" },
      { id: "b", startDate: "2026-08-01T10:00:00.000Z" },
      { id: "c", startDate: "2025-12-01T10:00:00.000Z" },
    ];
    expect(sortRentalsMostRecentFirst(rentals).map((r) => r.id)).toEqual(["b", "a", "c"]);
    expect(rentals.map((r) => r.id)).toEqual(["a", "b", "c"]);
  });
});

describe("buildPaymentNotes (AUDIT M10)", () => {
  const paidAt = "2026-08-01T10:00:00.000Z";

  it("ajoute la date du paiement, puis la retire à l'annulation", () => {
    const paid = buildPaymentNotes("Clés chez Paul", true, paidAt);
    expect(paid).toBe("Clés chez Paul\nPayé le 01/08/2026");
    expect(buildPaymentNotes(paid, false, paidAt)).toBe("Clés chez Paul");
  });

  it("vide les notes qui ne contenaient que cette ligne", () => {
    expect(buildPaymentNotes("Payé le 01/08/2026", false, paidAt)).toBeUndefined();
  });

  it("garde une ligne complétée à la main", () => {
    expect(buildPaymentNotes("Payé le 01/08/2026 par chèque", false, paidAt)).toBe("Payé le 01/08/2026 par chèque");
  });
});
