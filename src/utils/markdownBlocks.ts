// markdownBlocks.ts — Découpage en blocs du texte mis en forme (Suggestions, page publique)

export type HeadingLevel = 1 | 2 | 3;

export type MarkdownBlock =
  | { type: "heading"; level: HeadingLevel; text: string; key: number }
  | { type: "blank"; key: number }
  | { type: "paragraph"; text: string; key: number }
  | { type: "list"; items: { text: string; key: number }[] };

/** `# Titre` à `###### Titre` (jusqu'à 3 espaces avant, au moins un espace après les dièses). */
const HEADING_PATTERN = /^ {0,3}(#{1,6})[ \t]+(.*?)\s*$/;

/**
 * Titre d'une ligne : niveau (1 = `#`, 2 = `##`, 3 = `###` et au-delà), texte et longueur
 * du préfixe à retirer. `null` si la ligne n'est pas un titre ou si le titre est vide.
 */
export const parseHeadingLine = (line: string): { level: HeadingLevel; text: string; prefixLength: number } | null => {
  const match = HEADING_PATTERN.exec(line);
  if (!match || match[2] === "") return null;
  const level = Math.min(match[1].length, 3) as HeadingLevel;
  return { level, text: match[2], prefixLength: line.indexOf(match[2]) };
};

/** Regroupe les lignes en blocs : titres, lignes vides, paragraphes et listes (lignes `- ` consécutives). */
export const parseMarkdownBlocks = (text: string): MarkdownBlock[] => {
  const lines = text.split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const heading = parseHeadingLine(line);
    if (heading) {
      blocks.push({ type: "heading", level: heading.level, text: heading.text, key: i });
      i++;
    } else if (line.startsWith("- ")) {
      const items: { text: string; key: number }[] = [];
      while (i < lines.length && lines[i].startsWith("- ")) {
        items.push({ text: lines[i].slice(2), key: i });
        i++;
      }
      blocks.push({ type: "list", items });
    } else if (line.trim() === "") {
      blocks.push({ type: "blank", key: i });
      i++;
    } else {
      blocks.push({ type: "paragraph", text: line, key: i });
      i++;
    }
  }
  return blocks;
};

/**
 * Change le niveau de titre d'une ligne (barre d'outils de `RichTextArea`) :
 * 0 = texte normal, 1 = `# `, 2 = `## `, 3 = `### `. L'ancien préfixe de titre est retiré.
 */
export const setHeadingLevel = (line: string, level: 0 | HeadingLevel): { line: string; oldPrefixLength: number; newPrefixLength: number } => {
  const heading = parseHeadingLine(line);
  const oldPrefixLength = heading?.prefixLength ?? 0;
  const body = heading ? line.slice(oldPrefixLength) : line;
  const prefix = level === 0 ? "" : `${"#".repeat(level)} `;
  return { line: prefix + body, oldPrefixLength, newPrefixLength: prefix.length };
};

/**
 * Texte sans mise en forme, pour les extraits des notifications et des emails :
 * retire les dièses des titres, les tirets des listes et les astérisques du gras et de l'italique.
 */
export const markdownToPlainText = (text: string): string =>
  text
    .split("\n")
    .map((line) => {
      const heading = parseHeadingLine(line);
      const content = heading ? heading.text : line.startsWith("- ") ? line.slice(2) : line;
      return content.replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/\*([^*\n]+)\*/g, "$1");
    })
    .join("\n");
