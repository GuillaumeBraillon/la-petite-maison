import { describe, expect, it } from "vitest";
import { markdownToPlainText, parseHeadingLine, parseMarkdownBlocks, setHeadingLevel } from "./markdownBlocks";

describe("parseHeadingLine", () => {
  it("reconnaît #, ## et ### avec leur niveau", () => {
    expect(parseHeadingLine("# Grand titre")).toEqual({ level: 1, text: "Grand titre", prefixLength: 2 });
    expect(parseHeadingLine("## Moyen titre")).toEqual({ level: 2, text: "Moyen titre", prefixLength: 3 });
    expect(parseHeadingLine("### Petit titre")).toEqual({ level: 3, text: "Petit titre", prefixLength: 4 });
  });

  it("ramène #### et au-delà au niveau 3", () => {
    expect(parseHeadingLine("#### Détail")?.level).toBe(3);
    expect(parseHeadingLine("###### Détail")?.level).toBe(3);
  });

  it("tolère des espaces autour et en fin de ligne", () => {
    expect(parseHeadingLine("  ##   Travaux  ")).toEqual({ level: 2, text: "Travaux", prefixLength: 7 });
  });

  it("ignore les lignes qui ne sont pas des titres", () => {
    expect(parseHeadingLine("#hashtag")).toBeNull();
    expect(parseHeadingLine("##")).toBeNull();
    expect(parseHeadingLine("## ")).toBeNull();
    expect(parseHeadingLine("####### Trop")).toBeNull();
    expect(parseHeadingLine("Le n°1 # bis")).toBeNull();
  });
});

describe("parseMarkdownBlocks", () => {
  it("découpe titres, paragraphes, lignes vides et listes", () => {
    const blocks = parseMarkdownBlocks("# Volets\nÀ repeindre.\n\n### Matériel\n- pinceaux\n- peinture");
    expect(blocks).toEqual([
      { type: "heading", level: 1, text: "Volets", key: 0 },
      { type: "paragraph", text: "À repeindre.", key: 1 },
      { type: "blank", key: 2 },
      { type: "heading", level: 3, text: "Matériel", key: 3 },
      {
        type: "list",
        items: [
          { text: "pinceaux", key: 4 },
          { text: "peinture", key: 5 },
        ],
      },
    ]);
  });
});

describe("setHeadingLevel", () => {
  it("transforme une ligne de texte en titre", () => {
    expect(setHeadingLevel("Volets", 1)).toEqual({ line: "# Volets", oldPrefixLength: 0, newPrefixLength: 2 });
    expect(setHeadingLevel("Volets", 3)).toEqual({ line: "### Volets", oldPrefixLength: 0, newPrefixLength: 4 });
  });

  it("change la taille d'un titre existant", () => {
    expect(setHeadingLevel("### Volets", 1)).toEqual({ line: "# Volets", oldPrefixLength: 4, newPrefixLength: 2 });
  });

  it("remet un titre en texte normal", () => {
    expect(setHeadingLevel("## Volets", 0)).toEqual({ line: "Volets", oldPrefixLength: 3, newPrefixLength: 0 });
    expect(setHeadingLevel("Volets", 0).line).toBe("Volets");
  });
});

describe("markdownToPlainText", () => {
  it("retire dièses, tirets et astérisques en gardant les lignes", () => {
    expect(markdownToPlainText("# Travaux\n- **volets** et *portail*\nTexte #1")).toBe("Travaux\nvolets et portail\nTexte #1");
  });
});
