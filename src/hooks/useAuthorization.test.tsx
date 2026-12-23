// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import type { Session } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthorization } from "./useAuthorization";

const lookup = vi.hoisted(() => vi.fn());
vi.mock("../services/supabaseClient", () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: lookup }) }),
      update: () => ({ eq: async () => ({ error: null }) }),
    }),
  },
}));

const session = { user: { id: "auth-1", email: "marie@example.com", user_metadata: {}, app_metadata: {} } } as unknown as Session;
const answer = (isAllowed: boolean) => ({ data: { id: "m1", is_allowed: isAllowed, email: "marie@example.com", auth_user_id: "auth-1" }, error: null });
const networkError = { data: null, error: { message: "Failed to fetch" } };

describe("useAuthorization (AUDIT I8)", () => {
  beforeEach(() => {
    lookup.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("une panne réseau n'est pas un refus, et « Réessayer » relance la vérification", async () => {
    lookup.mockResolvedValueOnce(networkError).mockResolvedValueOnce(answer(true));
    const { result } = renderHook(() => useAuthorization(session));

    await waitFor(() => expect(result.current.error).toBe("Failed to fetch"));
    expect(result.current).toMatchObject({ isAuthorized: null, loading: false });

    act(() => result.current.retry());
    await waitFor(() => expect(result.current.isAuthorized).toBe(true));
    expect(result.current.error).toBeNull();
  });

  it("réessaie seul quand le réseau revient", async () => {
    lookup.mockResolvedValueOnce(networkError).mockResolvedValueOnce(answer(true));
    const { result } = renderHook(() => useAuthorization(session));
    await waitFor(() => expect(result.current.error).not.toBeNull());

    act(() => void window.dispatchEvent(new Event("online")));
    await waitFor(() => expect(result.current.isAuthorized).toBe(true));
  });

  it("un membre non autorisé reste refusé, sans erreur", async () => {
    lookup.mockResolvedValue(answer(false));
    const { result } = renderHook(() => useAuthorization(session));
    await waitFor(() => expect(result.current.isAuthorized).toBe(false));
    expect(result.current.error).toBeNull();
  });

  it("ne revérifie pas un compte déjà vérifié quand la session est renouvelée", async () => {
    lookup.mockResolvedValue(answer(true));
    const { result, rerender } = renderHook(({ current }) => useAuthorization(current), { initialProps: { current: session } });
    await waitFor(() => expect(result.current.isAuthorized).toBe(true));
    rerender({ current: { ...session } });
    expect(result.current).toMatchObject({ isAuthorized: true, loading: false });
    expect(lookup).toHaveBeenCalledTimes(1);
  });
});
