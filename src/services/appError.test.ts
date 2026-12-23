import { describe, expect, it } from "vitest";
import { getErrorMessage } from "./appError";
import { getAuthErrorMessage } from "./authErrors";

describe("getErrorMessage (AUDIT M4)", () => {
  it("garde le détail d'une erreur Supabase, qui n'est pas une `Error`", () => {
    const message = getErrorMessage({ code: "42501", message: "permission denied" }, "Impossible de supprimer.");
    expect(message).toContain("Impossible de supprimer.");
    expect(message).toContain("42501");
    expect(message).toContain("permission denied");
  });

  it("affiche le message d'une `Error`, ou le texte de repli s'il est vide", () => {
    expect(getErrorMessage(new Error("Nom déjà utilisé."), "Repli.")).toBe("Nom déjà utilisé.");
    expect(getErrorMessage(new Error(""), "Repli.")).toBe("Repli.");
    expect(getErrorMessage(undefined, "Repli.")).toBe("Repli.");
  });
});

describe("getAuthErrorMessage (AUDIT M6)", () => {
  it("traduit les erreurs courantes", () => {
    expect(getAuthErrorMessage(Object.assign(new Error("Invalid login credentials"), { code: "invalid_credentials" }))).toBe(
      "Email ou mot de passe incorrect."
    );
  });

  it("reconnaît une panne réseau", () => {
    expect(getAuthErrorMessage(Object.assign(new Error("Failed to fetch"), { name: "AuthRetryableFetchError" }))).toMatch(/Vérifiez votre réseau/);
  });

  it("garde le texte d'origine d'une erreur inconnue", () => {
    expect(getAuthErrorMessage(new Error("Something odd."))).toBe("L'opération a échoué (Something odd).");
  });
});
