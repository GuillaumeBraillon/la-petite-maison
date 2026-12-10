// ============================================================
// whatsNewParser.ts — Extraction d'une version depuis WHATS_NEW.md
// ============================================================

import whatsNew from "../../WHATS_NEW.md?raw";
import { parseAllVersionsFromRaw, parseVersionsAfterFromRaw } from "./changelogParser";
import type { ParsedChangelog } from "./changelogParser";

/**
 * Extrait toutes les versions de WHATS_NEW.md plus récentes que `lastSeenVersion`.
 * Retournées du plus récent au plus ancien.
 */
export const parseWhatsNewVersionsAfter = (lastSeenVersion: string | null): ParsedChangelog[] => parseVersionsAfterFromRaw(whatsNew, lastSeenVersion);

/**
 * Extrait l'historique complet des versions de WHATS_NEW.md.
 * Retourné du plus récent au plus ancien.
 */
export const parseWhatsNewAllVersions = (): ParsedChangelog[] => parseAllVersionsFromRaw(whatsNew);
