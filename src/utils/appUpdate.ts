/** Contenu de `/version.json`, publié à chaque build (voir `vite.config.ts`). */
export interface RemoteAppVersion {
  version?: string;
  buildId?: string;
}

/**
 * Indique si le build publié est différent de celui qui tourne.
 * Une réponse illisible ou sans `buildId` ne déclenche jamais la mise à jour.
 */
export const isNewBuildAvailable = (currentBuildId: string, remote: unknown): boolean => {
  if (!remote || typeof remote !== "object") return false;
  const { buildId } = remote as RemoteAppVersion;
  return typeof buildId === "string" && buildId.length > 0 && buildId !== currentBuildId;
};
