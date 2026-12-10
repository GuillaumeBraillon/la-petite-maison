import { describe, expect, it } from "vitest";
import { isTopModal, openModalCount, pushModal } from "./modalStack";

describe("modalStack (ROADMAP A11Y-01)", () => {
  it("seule la modale du dessus réagit, et la pile se vide dans n'importe quel ordre", () => {
    const removeFirst = pushModal("a");
    const removeSecond = pushModal("b");
    expect(isTopModal("b")).toBe(true);
    expect(isTopModal("a")).toBe(false);
    expect(openModalCount()).toBe(2);

    removeSecond();
    expect(isTopModal("a")).toBe(true);
    removeFirst();
    expect(openModalCount()).toBe(0);
  });

  it("retirer deux fois la même modale ne retire pas les autres", () => {
    const removeFirst = pushModal("a");
    const removeSecond = pushModal("b");
    removeSecond();
    removeSecond();
    expect(isTopModal("a")).toBe(true);
    removeFirst();
  });
});
