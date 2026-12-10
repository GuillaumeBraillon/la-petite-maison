import { describe, expect, it } from "vitest";
import { makeRental } from "../test/factories";
import { removeRental, upsertRental } from "./rentalCollection";

const july = makeRental({ id: "b", startDate: "2026-07-01T12:00:00Z" });
const august = makeRental({ id: "c", startDate: "2026-08-01T12:00:00Z" });

describe("liste des locations mise à jour localement (ROADMAP FE-06)", () => {
  it("ajoute une location à sa place, par date d'arrivée", () => {
    const june = makeRental({ id: "a", startDate: "2026-06-01T12:00:00Z" });
    expect(upsertRental([july, august], june).map((rental) => rental.id)).toEqual(["a", "b", "c"]);
  });

  it("remplace une location modifiée et la replace si ses dates changent", () => {
    const moved = { ...july, startDate: "2026-09-01T12:00:00Z", status: "confirmed" as const };
    const result = upsertRental([july, august], moved);
    expect(result.map((rental) => rental.id)).toEqual(["c", "b"]);
    expect(result[1].status).toBe("confirmed");
  });

  it("retire une location supprimée", () => {
    expect(removeRental([july, august], "b").map((rental) => rental.id)).toEqual(["c"]);
  });
});
