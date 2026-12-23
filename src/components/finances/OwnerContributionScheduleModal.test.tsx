// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { makeMember } from "../../test/factories";
import { OwnerContributionScheduleModal } from "./OwnerContributionScheduleModal";

const modal = (isOpen: boolean) => (
  <OwnerContributionScheduleModal
    isOpen={isOpen}
    owners={[makeMember({ id: "owner-1", role: "owner" })]}
    saving={false}
    currentYear={2026}
    onClose={vi.fn()}
    onSubmit={vi.fn()}
  />
);

it("un rechargement des membres garde la saisie, une réouverture repart de zéro (AUDIT M2)", () => {
  const { rerender } = render(modal(true));
  fireEvent.change(screen.getByLabelText(/Montant/), { target: { value: "250" } });

  rerender(modal(true));
  expect(screen.getByLabelText(/Montant/)).toHaveProperty("value", "250");

  rerender(modal(false));
  rerender(modal(true));
  expect(screen.getByLabelText(/Montant/)).toHaveProperty("value", "100");
});
