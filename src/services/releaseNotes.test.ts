import { describe, expect, it } from "vitest";
import { hasUserFacingNotes, listVersions, shouldNotifyDeploy, TECHNICAL_RELEASE_NOTE } from "./releaseNotes";
import { parseVersionsAfterFromRaw } from "./changelogParser";

const raw = `# Nouveautés

## [0.3.110] - 10 décembre 2026

${TECHNICAL_RELEASE_NOTE}

## [0.3.109] - 10 décembre 2026

${TECHNICAL_RELEASE_NOTE}

## [0.3.108] - 10 décembre 2026

### Ce qui change pour vous

- **Finances** : une nouveauté visible.

## [0.3.107] - 9 décembre 2026

### Ce qui change pour vous

- **Calendrier** : autre nouveauté.
`;

describe("versions techniques (ROADMAP OPS-05)", () => {
  it("liste les versions de la plus récente à la plus ancienne", () => {
    expect(listVersions(raw)).toEqual(["0.3.110", "0.3.109", "0.3.108", "0.3.107"]);
  });

  it("repère une version sans puce", () => {
    expect(hasUserFacingNotes(raw, "0.3.110")).toBe(false);
    expect(hasUserFacingNotes(raw, "0.3.108")).toBe(true);
    expect(hasUserFacingNotes(raw, "9.9.9")).toBe(false);
  });

  it("ne notifie pas un push de versions techniques", () => {
    expect(shouldNotifyDeploy(raw, "0.3.108", "0.3.110")).toBe(false);
    expect(shouldNotifyDeploy(raw, "0.3.110", "0.3.110")).toBe(false);
  });

  it("notifie si une des versions poussées ensemble a des nouveautés", () => {
    expect(shouldNotifyDeploy(raw, "0.3.107", "0.3.110")).toBe(true);
    expect(shouldNotifyDeploy(raw, "0.3.107", "0.3.108")).toBe(true);
  });

  it("juge la version courante seule si la précédente est inconnue", () => {
    expect(shouldNotifyDeploy(raw, "0.1.0", "0.3.110")).toBe(false);
    expect(shouldNotifyDeploy(raw, "0.1.0", "0.3.108")).toBe(true);
  });

  it("n'affiche pas les versions techniques dans « Nouveautés »", () => {
    expect(parseVersionsAfterFromRaw(raw, "0.3.108")).toEqual([]);
    expect(parseVersionsAfterFromRaw(raw, "0.3.107").map((entry) => entry.version)).toEqual(["0.3.108"]);
  });
});
