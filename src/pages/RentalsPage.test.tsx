// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { makeMember } from "../test/factories";
import { TestAppProviders } from "../test/renderWithProviders";
import { RentalsPage } from "./RentalsPage";

vi.mock("../services/supabaseClient", () => ({ supabase: {} }));

const yearShown = (props: ComponentProps<typeof RentalsPage>): string => {
  render(
    <TestAppProviders currentMember={makeMember({ role: "admin" })}>
      <RentalsPage {...props} />
    </TestAppProviders>
  );
  return screen.getByLabelText<HTMLSelectElement>("Année").value;
};

describe("RentalsPage : année affichée à l'ouverture (AUDIT M9)", () => {
  const currentYear = new Date().getFullYear();

  it("depuis le menu : l'année en cours", () => {
    expect(yearShown({ initialStatusFilter: "all", initialPaymentFilter: "all", initialOwnerFilter: "all" })).toBe(String(currentYear));
  });

  it("depuis un compteur du tableau de bord : l'année du compteur", () => {
    expect(yearShown({ initialStatusFilter: "pending", initialYearFilter: currentYear })).toBe(String(currentYear));
  });

  it("depuis un email ou les paiements en attente : toutes les années", () => {
    expect(yearShown({ initialStatusFilter: "pending" })).toBe("all");
  });
});
