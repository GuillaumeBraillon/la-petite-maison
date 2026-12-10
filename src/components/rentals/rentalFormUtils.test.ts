import { describe, expect, it } from "vitest";
import { buildInitialRentalFormValues } from "./rentalFormUtils";

const week = { startDate: "2026-07-05T10:00:00.000Z", endDate: "2026-07-12T10:00:00.000Z", guestCount: 2 };

describe("buildInitialRentalFormValues", () => {
  it("calcule le tarif automatique quand aucun tarif n'est fourni", () => {
    expect(buildInitialRentalFormValues(week, { isRestricted: false }).price).toBe(70);
  });

  it("garde un tarif à 0 € (location gratuite, ROADMAP DATA-05)", () => {
    expect(buildInitialRentalFormValues({ ...week, price: 0 }, { isRestricted: false }).price).toBe(0);
  });

  it("garde un tarif saisi à la main", () => {
    expect(buildInitialRentalFormValues({ ...week, price: 123 }, { isRestricted: false }).price).toBe(123);
  });

  it("impose le propriétaire, le membre et le statut en création restreinte", () => {
    const values = buildInitialRentalFormValues(week, { isRestricted: true, restrictedOwnerId: "owner-1", restrictedSubMemberId: "member-1" });
    expect(values).toMatchObject({ ownerId: "owner-1", subMemberId: "member-1", status: "pending" });
  });

  it("efface les dates réelles d'une location non terminée", () => {
    const values = buildInitialRentalFormValues(
      { ...week, status: "confirmed", actualStartDate: "2026-07-06T10:00:00.000Z", actualEndDate: "2026-07-11T10:00:00.000Z" },
      { isRestricted: false }
    );
    expect(values.actualStartDate).toBeUndefined();
    expect(values.actualEndDate).toBeUndefined();
  });
});
