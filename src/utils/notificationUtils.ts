import { markdownToPlainText } from "./markdownBlocks";

/**
 * Calcule et deduplique les listes de destinataires observers.
 *
 * - `validatorRecipients` : validateurs (admins + owners editeurs) sans les exclus.
 * - `ownerObserverRecipients` : proprietaires observateurs (owners) exclus des validateurs et des exclus.
 *
 * @param params.ownerEmails - Liste brute des emails de owners.
 * @param params.validatorEmails - Liste brute des emails de validateurs.
 * @param params.excludedEmails - Ensemble d'emails a exclure (deja notifies personnellement).
 * @returns Objet contenant `validatorRecipients` et `ownerObserverRecipients`.
 */
export const getObserverRecipients = (params: {
  ownerEmails: string[];
  validatorEmails: string[];
  excludedEmails: Set<string>;
}): { validatorRecipients: string[]; ownerObserverRecipients: string[] } => {
  const { ownerEmails, validatorEmails, excludedEmails } = params;

  const validatorRecipients = Array.from(new Set(validatorEmails.filter((email) => !excludedEmails.has(email))));
  const ownerObserverRecipients = Array.from(new Set(ownerEmails.filter((email) => !excludedEmails.has(email) && !validatorRecipients.includes(email))));

  return { validatorRecipients, ownerObserverRecipients };
};

/** Découpe une liste en paquets : les fonctions d'envoi acceptent 50 destinataires au plus par appel. */
export const chunkRecipients = <T>(items: T[], size = 50): T[][] => {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) chunks.push(items.slice(index, index + size));
  return chunks;
};

/** Extrait d'un message pour une notification : sans mise en forme, espaces regroupés, coupé au mot près avec « … ». */
export const buildMessageExcerpt = (text: string, maxLength = 140): string => {
  const compact = markdownToPlainText(text).replace(/\s+/g, " ").trim();
  if (compact.length <= maxLength) return compact;
  const cut = compact.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > maxLength * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
};

/**
 * Destinataires d'une publication dans les Suggestions (ROADMAP NOTIF-03) : tous les membres
 * autorisés ayant un email, sans doublon, sauf l'auteur (inutile de le prévenir de son propre message).
 */
export const getSuggestionRecipients = (memberEmails: (string | null | undefined)[], authorEmail: string | null): string[] => {
  const normalizedAuthor = authorEmail?.trim().toLowerCase() ?? null;
  const recipients = new Set<string>();
  for (const email of memberEmails) {
    const normalized = email?.trim().toLowerCase();
    if (normalized && normalized !== normalizedAuthor) recipients.add(normalized);
  }
  return [...recipients];
};
