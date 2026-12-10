// ============================================================
// releaseNotes.ts — Versions « techniques » de WHATS_NEW.md (ROADMAP OPS-05)
// ============================================================
// Aucun import : ce fichier est aussi exécuté tel quel par Node en CI
// (`scripts/should-notify-deploy.ts`), qui retire les types à la volée.

/**
 * Texte d'une version sans nouveauté visible. Une entrée de WHATS_NEW.md sans puce
 * (« - … ») est une version technique : pas de fenêtre « Nouveautés », pas d'entrée
 * dans l'historique et pas de notification de mise à jour.
 */
export const TECHNICAL_RELEASE_NOTE = "_Version technique : rien ne change pour vous._";

/** Versions du fichier, de la plus récente à la plus ancienne. */
export const listVersions = (raw: string): string[] => [...raw.matchAll(/^## \[(\d+\.\d+\.\d+)\]/gm)].map((match) => match[1]);

const getVersionBlock = (raw: string, version: string): string | null => {
  const header = new RegExp(`^## \\[${version.replace(/\./g, "\\.")}\\].*$`, "m").exec(raw);
  if (!header) return null;
  const start = header.index + header[0].length;
  const next = /^## \[/m.exec(raw.slice(start));
  return raw.slice(start, next ? start + next.index : raw.length);
};

/** Vrai si l'entrée de cette version contient au moins une puce destinée aux utilisateurs. */
export const hasUserFacingNotes = (raw: string, version: string): boolean => {
  const block = getVersionBlock(raw, version);
  return block !== null && block.split("\n").some((line) => line.trim().startsWith("- "));
};

/**
 * Faut-il annoncer la mise à jour aux membres ? Oui si au moins une version publiée depuis
 * `previousVersion` (exclue) jusqu'à `currentVersion` (incluse) a des notes pour eux.
 * Plusieurs commits poussés ensemble sont ainsi jugés ensemble.
 */
export const shouldNotifyDeploy = (raw: string, previousVersion: string, currentVersion: string): boolean => {
  if (previousVersion === currentVersion) return false;
  const versions = listVersions(raw);
  const currentIndex = versions.indexOf(currentVersion);
  if (currentIndex === -1) return false;
  const previousIndex = versions.indexOf(previousVersion);
  const published = previousIndex > currentIndex ? versions.slice(currentIndex, previousIndex) : [currentVersion];
  return published.some((version) => hasUserFacingNotes(raw, version));
};
