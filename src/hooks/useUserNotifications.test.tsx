// @vitest-environment jsdom
import { renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useUserNotifications } from "./useUserNotifications";

vi.mock("../services/supabaseClient", () => {
  const channel = { on: () => channel, subscribe: () => channel };
  const row = { id: "n-1", user_id: "u-1", type: "t", title: "Titre", body: "Texte", url: null, is_read: true, created_at: "2026-01-01T00:00:00.000Z" };
  const list = { eq: () => list, order: () => list, limit: async () => ({ data: [row], error: null, count: 20 }) };
  const countQuery = { eq: (column: string) => (column === "is_read" ? Promise.resolve({ error: null, count: 12 }) : countQuery) };
  return {
    supabase: {
      auth: {
        getSession: async () => ({ data: { session: { user: { id: "u-1" } } } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
      },
      from: () => ({ select: (_columns: string, options: { head?: boolean }) => (options.head ? countQuery : list) }),
      channel: () => channel,
      removeChannel: vi.fn(),
    },
  };
});

it("compte toutes les non lues, même absentes des dernières affichées (AUDIT M13)", async () => {
  const { result } = renderHook(() => useUserNotifications());
  await waitFor(() => expect(result.current.unreadCount).toBe(12));
  expect(result.current.notifications).toHaveLength(1);
  expect(result.current.totalCount).toBe(20);
});
