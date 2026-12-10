import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import type { Member, Rental } from "../types";
import { fetchCurrentMember, fetchMembers, fetchRentals } from "../services/api";
import { useError } from "../contexts/ErrorContext";
import { removeRental, upsertRental } from "../utils/rentalCollection";

/**
 * Données partagées par toutes les vues : membre courant, membres et locations.
 * `onLoaded` est appelé après chaque chargement complet déclenché par la session
 * (le premier sert à ouvrir la vue d'un lien d'email).
 */
export const useAppData = (session: Session, onLoaded: (member: Member | null) => void) => {
  const [currentMember, setCurrentMember] = useState<Member | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [rentals, setRentals] = useState<Rental[]>([]);
  const [loading, setLoading] = useState(true);
  const hasLoadedOnceRef = useRef(false);
  const onLoadedRef = useRef(onLoaded);
  onLoadedRef.current = onLoaded;
  const { setError } = useError();

  const refresh = useCallback(async (): Promise<Member | null> => {
    try {
      const [member, loadedMembers, loadedRentals] = await Promise.all([fetchCurrentMember(session), fetchMembers(), fetchRentals()]);
      if (!member) {
        throw new Error("Membre courant introuvable.");
      }

      setCurrentMember(member);
      setMembers(loadedMembers);
      setRentals(loadedRentals);
      return member;
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : "Erreur de chargement.",
        context: "Chargement des données",
      });
      return null;
    }
  }, [session, setError]);

  useEffect(() => {
    void (async () => {
      // Le loading plein écran ne doit s'afficher qu'au tout premier chargement.
      // Sans ce garde, un rafraîchissement de session en arrière-plan (ex: retour
      // sur l'onglet après un token refresh Supabase) redéclenche cet effet
      // (via l'identité de `refresh`) et démonte/remonte AppViewRouter, ce qui
      // fait perdre l'état local des pages (formulaires en cours de saisie, filtres...).
      const isInitialLoad = !hasLoadedOnceRef.current;
      if (isInitialLoad) setLoading(true);
      const member = await refresh();
      hasLoadedOnceRef.current = true;
      if (isInitialLoad) setLoading(false);
      onLoadedRef.current(member);
    })();
  }, [refresh]);

  const setCurrentMemberEmailNotifications = useCallback((enabled: boolean): void => {
    setCurrentMember((prev) => (prev ? { ...prev, emailNotificationsEnabled: enabled } : prev));
  }, []);

  // ROADMAP FE-06 : après une action sur une location, on remplace la ligne renvoyée par
  // la base au lieu de recharger le membre courant, tous les membres et toutes les locations.
  const saveRentalLocally = useCallback((rental: Rental): void => {
    setRentals((current) => upsertRental(current, rental));
  }, []);

  const removeRentalLocally = useCallback((rentalId: string): void => {
    setRentals((current) => removeRental(current, rentalId));
  }, []);

  return { currentMember, members, rentals, loading, refresh, setCurrentMemberEmailNotifications, saveRentalLocally, removeRentalLocally };
};
