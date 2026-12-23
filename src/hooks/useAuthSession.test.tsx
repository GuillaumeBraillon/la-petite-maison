// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { recordMemberLogin } from "../services/apiCrud";
import { useAuthSession } from "./useAuthSession";

type AuthListener = (event: string, session: unknown) => void;
const auth = vi.hoisted(() => ({ listener: undefined as AuthListener | undefined, session: { user: { id: "auth-1" } } }));

vi.mock("../services/apiCrud", () => ({ recordMemberLogin: vi.fn(async () => undefined) }));
vi.mock("../services/supabaseClient", () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: auth.session } }),
      onAuthStateChange: (listener: AuthListener) => {
        auth.listener = listener;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    },
  },
}));

it("n'enregistre la connexion d'un compte qu'une fois au démarrage (AUDIT M3)", async () => {
  window.history.replaceState(null, "", "/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid");
  const { result } = renderHook(() => useAuthSession());
  act(() => auth.listener?.("SIGNED_IN", { ...auth.session }));
  await waitFor(() => expect(result.current.authLoading).toBe(false));

  expect(recordMemberLogin).toHaveBeenCalledTimes(1);
  expect(result.current.hashError).toContain("Demandez un nouveau lien");
});
