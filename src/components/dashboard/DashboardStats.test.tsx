// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makeMember, makeRental } from "../../test/factories";
import { DashboardStats } from "./DashboardStats";

describe("DashboardStats", () => {
  it("affiche le budget total de l'année, pour la maison et par propriétaire", () => {
    const year = new Date().getFullYear();
    const owner = makeMember({ id: "owner-1", role: "owner" });
    const stay = { startDate: `${year}-07-05T10:00:00Z`, endDate: `${year}-07-12T10:00:00Z` };
    const rental = makeRental({ ...stay, status: "completed", isPaid: true, price: 70, electricityCost: 12, totalPrice: 90 });

    render(<DashboardStats rentals={[rental]} members={[owner]} currentMember={owner} />);

    expect(screen.getByText(`Budget total (${year})`)).toBeTruthy();
    expect(screen.getByText("Budget total")).toBeTruthy();
    expect(screen.getAllByText("90 €")).toHaveLength(2);
    // Total saisi à la main : l'écart de 8 € est dans la part location.
    expect(screen.getAllByText("78 €")).toHaveLength(2);
    expect(screen.getAllByText("12 €")).toHaveLength(2);
  });
});
