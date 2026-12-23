// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import type { Session } from "@supabase/supabase-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ErrorProvider } from "../contexts/ErrorContext";
import { fetchCurrentMember, fetchMembers, fetchRentals } from "../services/api";
import { makeMember } from "../test/factories";
import { useAppData } from "./useAppData";

vi.mock("../services/api", () => ({ fetchCurrentMember: vi.fn(), fetchMembers: vi.fn(), fetchRentals: vi.fn() }));

const makeSession = (userId: string) => ({ user: { id: userId } }) as unknown as Session;

beforeEach(() => {
  vi.mocked(fetchCurrentMember).mockReset().mockResolvedValue(makeMember());
  vi.mocked(fetchMembers).mockReset().mockResolvedValue([]);
  vi.mocked(fetchRentals).mockReset().mockResolvedValue([]);
});
afterEach(() => vi.restoreAllMocks());

const setup = async () => {
  const view = renderHook(({ session }) => useAppData(session, vi.fn()), { initialProps: { session: makeSession("a") }, wrapper: ErrorProvider });
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  return view;
};

it("un renouvellement de session ne recharge rien, un autre compte recharge tout (AUDIT M3)", async () => {
  const { rerender } = await setup();
  rerender({ session: makeSession("a") });
  expect(fetchRentals).toHaveBeenCalledTimes(1);

  rerender({ session: makeSession("b") });
  await waitFor(() => expect(fetchRentals).toHaveBeenCalledTimes(2));
});

it("au retour sur l'app, relit les données seulement si elles ont vieilli", async () => {
  await setup();
  await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
  expect(fetchRentals).toHaveBeenCalledTimes(1);

  const later = Date.now() + 2 * 60 * 1000;
  vi.spyOn(Date, "now").mockReturnValue(later);
  await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
  expect(fetchRentals).toHaveBeenCalledTimes(2);
});
