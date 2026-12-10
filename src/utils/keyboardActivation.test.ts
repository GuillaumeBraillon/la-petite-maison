import { describe, expect, it, vi } from "vitest";
import type { KeyboardEvent } from "react";
import { clickOnEnterOrSpace } from "./keyboardActivation";

const makeEvent = (key: string, onChild = false) => {
  const element = { click: vi.fn() };
  const event = {
    key,
    currentTarget: element,
    target: onChild ? {} : element,
    preventDefault: vi.fn(),
  };
  return { element, event: event as unknown as KeyboardEvent<HTMLElement> };
};

describe("clickOnEnterOrSpace (ROADMAP A11Y-01)", () => {
  it.each(["Enter", " "])("clique sur l'élément avec « %s »", (key) => {
    const { element, event } = makeEvent(key);
    clickOnEnterOrSpace(event);
    expect(element.click).toHaveBeenCalledTimes(1);
    expect(event.preventDefault).toHaveBeenCalled();
  });

  it("ignore les autres touches", () => {
    const { element, event } = makeEvent("a");
    clickOnEnterOrSpace(event);
    expect(element.click).not.toHaveBeenCalled();
  });

  it("ignore une touche pressée sur un enfant (bouton dans la carte)", () => {
    const { element, event } = makeEvent("Enter", true);
    clickOnEnterOrSpace(event);
    expect(element.click).not.toHaveBeenCalled();
  });
});
