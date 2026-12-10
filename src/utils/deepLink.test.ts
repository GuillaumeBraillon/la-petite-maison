import { describe, expect, it } from "vitest";
import { parseDeepLink } from "./deepLink";

const editor = { id: "m1", role: "owner" as const, isEditor: true, ownerId: undefined };
const reader = { id: "m2", role: "owner" as const, isEditor: false, ownerId: undefined };
const subMember = { id: "m3", role: "sub_member" as const, isEditor: false, ownerId: "m2" };

describe("parseDeepLink (ROADMAP FE-06)", () => {
  it("ouvre les locations avec le statut demandé", () => {
    expect(parseDeepLink("?view=rentals&status=pending", editor)).toEqual({ view: "rentals", statusFilter: "pending", ownerFilter: undefined });
  });

  it("pré-sélectionne le propriétaire selon le rôle", () => {
    expect(parseDeepLink("?view=rentals", reader)?.ownerFilter).toBe("m2");
    expect(parseDeepLink("?view=rentals", subMember)?.ownerFilter).toBe("m2");
  });

  it("ignore un statut inconnu", () => {
    expect(parseDeepLink("?view=rentals&status=pirate", editor)?.statusFilter).toBeUndefined();
  });

  it("ouvre le calendrier et les suggestions", () => {
    expect(parseDeepLink("?view=calendar", editor)).toEqual({ view: "calendar" });
    expect(parseDeepLink("?view=suggestions", null)).toEqual({ view: "suggestions" });
  });

  it("ne fait rien sans vue connue", () => {
    expect(parseDeepLink("", editor)).toBeNull();
    expect(parseDeepLink("?view=finances", editor)).toBeNull();
  });
});
