import { useCallback, useEffect, useState } from "react";
import { updateMember } from "../services/apiCrud";
import type { Member } from "../types";
import { getErrorMessage } from "../services/appError";

interface UseEmailNotificationsReturn {
  isEnabled: boolean;
  /** Renvoie le message d'erreur, ou `null` si l'enregistrement a réussi. */
  toggle: () => Promise<string | null>;
  loading: boolean;
  error: string | null;
}

/**
 * Gère la préférence d'emails transactionnels du membre courant.
 *
 * - Synchronise l'état depuis `currentMember.emailNotificationsEnabled` via
 *   useEffect pour réagir au chargement asynchrone de currentMember.
 * - `toggle()` persiste le changement en base via `updateMember`, puis met
 *   à jour l'état local de manière optimiste.
 * - `toggle()` renvoie le message d'erreur (aussi exposé dans `error`) : l'état
 *   React n'est pas encore à jour quand l'appelant reprend la main.
 */
export const useEmailNotifications = (currentMember: Member | null | undefined, onSuccess?: (newValue: boolean) => void): UseEmailNotificationsReturn => {
  const [isEnabled, setIsEnabled] = useState<boolean>(currentMember?.emailNotificationsEnabled ?? false);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    setIsEnabled(currentMember?.emailNotificationsEnabled ?? false);
  }, [currentMember?.emailNotificationsEnabled]);

  const [error, setError] = useState<string | null>(null);

  const toggle = useCallback(async (): Promise<string | null> => {
    if (!currentMember) return null;

    setLoading(true);
    setError(null);
    try {
      const newValue = !isEnabled;
      await updateMember(currentMember.id, { emailNotificationsEnabled: newValue });
      setIsEnabled(newValue);
      onSuccess?.(newValue);
      return null;
    } catch (err: unknown) {
      const message = getErrorMessage(err, "Erreur lors de la mise à jour.");
      setError(message);
      return message;
    } finally {
      setLoading(false);
    }
  }, [currentMember, isEnabled, onSuccess]);

  return { isEnabled, toggle, loading, error };
};
