import { describe, expect, it } from "vitest";
import { isNewBuildAvailable } from "./appUpdate";

describe("isNewBuildAvailable", () => {
  it("détecte un build différent", () => {
    expect(isNewBuildAvailable("abc", { version: "0.3.93", buildId: "def" })).toBe(true);
  });

  it("ignore le même build", () => {
    expect(isNewBuildAvailable("abc", { version: "0.3.93", buildId: "abc" })).toBe(false);
  });

  it("ignore une réponse illisible ou incomplète", () => {
    expect(isNewBuildAvailable("abc", null)).toBe(false);
    expect(isNewBuildAvailable("abc", "<!doctype html>")).toBe(false);
    expect(isNewBuildAvailable("abc", { version: "0.3.93" })).toBe(false);
    expect(isNewBuildAvailable("abc", { buildId: "" })).toBe(false);
  });
});
