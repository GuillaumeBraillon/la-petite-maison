// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MemberForm } from "./MemberForm";

const renderNewMemberForm = (canToggleAuth: boolean) =>
  render(
    <MemberForm
      canToggleAuth={canToggleAuth}
      onSubmit={vi.fn().mockResolvedValue(undefined)}
      onAuthorize={vi.fn().mockResolvedValue(undefined)}
      onCancel={vi.fn()}
    />
  );

describe("MemberForm : « Créer et autoriser »", () => {
  it("est proposé à qui peut autoriser un membre (admin)", () => {
    renderNewMemberForm(true);
    expect(screen.getByRole("button", { name: /Créer et autoriser/ })).toBeTruthy();
  });

  // La base refuse l'autorisation à un validateur (SEC-04, décision D6) : le bouton créerait le membre puis échouerait.
  it("n'est pas proposé à un validateur, qui ne peut pas autoriser", () => {
    renderNewMemberForm(false);
    expect(screen.queryByRole("button", { name: /Créer et autoriser/ })).toBeNull();
  });
});
