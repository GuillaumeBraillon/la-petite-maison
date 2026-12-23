// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LoginView } from "./LoginView";

const signUp = (created: boolean) => {
  const onSignUp = vi.fn(async () => created);
  render(
    <LoginView
      onLoginGoogle={vi.fn()}
      onLoginEmail={vi.fn()}
      onSignUp={onSignUp}
      onResetPassword={vi.fn()}
      loadingGoogle={false}
      loadingEmail={false}
      loadingSignUp={false}
      loadingReset={false}
    />
  );
  fireEvent.click(screen.getByRole("button", { name: "Utiliser une adresse email" }));
  fireEvent.click(screen.getByRole("button", { name: "Créer un compte" }));
  fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: "marie@example.com" } });
  fireEvent.change(screen.getByLabelText(/^Mot de passe/), { target: { value: "Motdepasse1!" } });
  fireEvent.change(screen.getByLabelText(/^Confirmer le mot de passe/), { target: { value: "Motdepasse1!" } });
  fireEvent.click(screen.getByRole("button", { name: "Créer mon compte" }));
  return onSignUp;
};

describe("LoginView : inscription (AUDIT M1)", () => {
  it("garde le formulaire et la saisie si l'inscription échoue", async () => {
    const onSignUp = signUp(false);
    await waitFor(() => expect(onSignUp).toHaveBeenCalledWith("marie@example.com", "Motdepasse1!"));
    expect(screen.getByLabelText(/^Email/)).toHaveProperty("value", "marie@example.com");
  });

  it("masque le formulaire après un succès", async () => {
    signUp(true);
    await waitFor(() => expect(screen.queryByLabelText(/^Email/)).toBeNull());
  });
});
