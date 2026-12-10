// Démonte les composants rendus par Testing Library après chaque test (tests *.test.tsx).
import { afterEach } from "vitest";

afterEach(async () => {
  if (typeof document === "undefined") return;
  const { cleanup } = await import("@testing-library/react");
  cleanup();
});
