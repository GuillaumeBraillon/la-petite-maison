import { describe, expect, it } from "vitest";
import { buildMessageExcerpt, chunkRecipients, getSuggestionRecipients } from "./notificationUtils";

describe("chunkRecipients", () => {
  it("découpe par paquets de 50 par défaut", () => {
    const emails = Array.from({ length: 120 }, (_, index) => `m${index}@ex.fr`);
    expect(chunkRecipients(emails).map((chunk) => chunk.length)).toEqual([50, 50, 20]);
    expect(chunkRecipients([])).toEqual([]);
  });
});

describe("buildMessageExcerpt", () => {
  it("garde un message court tel quel, espaces regroupés", () => {
    expect(buildMessageExcerpt("  Un   nouveau\nbarbecue ?  ")).toBe("Un nouveau barbecue ?");
  });

  it("coupe un message long au mot près", () => {
    const excerpt = buildMessageExcerpt("Il faudrait racheter des transats pour la terrasse cet été", 30);
    expect(excerpt).toBe("Il faudrait racheter des…");
    expect(excerpt.length).toBeLessThanOrEqual(31);
  });

  it("retire la mise en forme (titres, listes, gras, italique)", () => {
    expect(buildMessageExcerpt("## Travaux **urgents**\n- volets *bleus*\n- portail")).toBe("Travaux urgents volets bleus portail");
  });
});

describe("getSuggestionRecipients", () => {
  it("prend tous les membres sauf l'auteur, sans doublon ni email vide", () => {
    expect(getSuggestionRecipients(["Marie@ex.fr", "jean@ex.fr", null, "marie@ex.fr", "", "paul@ex.fr"], "JEAN@ex.fr")).toEqual(["marie@ex.fr", "paul@ex.fr"]);
  });

  it("garde tout le monde si l'auteur n'a pas d'email", () => {
    expect(getSuggestionRecipients(["a@ex.fr", "b@ex.fr"], null)).toEqual(["a@ex.fr", "b@ex.fr"]);
  });
});
