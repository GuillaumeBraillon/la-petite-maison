import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import type { Member, Rental } from "../types";
import { fetchCurrentMember, fetchMembers, fetchRentals } from "../services/api";
import { buildAppError } from "../services/appError";
import { useError } from "../contexts/ErrorContext";
import { removeRental, upsertRental } from "../utils/rentalCollection";

/** Au retour sur l'app, les données plus anciennes que ce délai sont relues. */
const STALE_AFTER_MS = 60 * 1000;

/**
 * Données partagées par toutes les vues : membre courant, membres et locations.
 * Elles sont chargées une fois par compte, puis relues au retour sur l'app si elles ont vieilli.
 * `onLoaded` est appelé après le chargement d'un compte (il ouvre la vue d'un lien d'email).
 */
export const useAppData = (session: Session, onLoaded: (member: Member | null) => void) => {
  const [currentMember, setCurrentMember] = useState<Member | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [rentals, setRentals] = useState<Rental[]>([]);
  const [loading, setLoading] = useState(true);
  const hasLoadedOnceRef = useRef(false);
  const onLoadedRef = useRef(onLoaded);
  onLoadedRef.current = onLoaded;
  // Supabase renvoie un nouvel objet session à chaque renouvellement du jeton : seul un changement
  // de compte doit recharger les données (AUDIT M3).
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const userId = session.user.id;
  const lastRefreshAtRef = useRef(0);
  const { setError } = useError();

  const refresh = useCallback(async (): Promise<Member | null> => {
    lastRefreshAtRef.current = Date.now();
    try {
      const [member, loadedMembers, loadedRentals] = await Promise.all([fetchCurrentMember(sessionRef.current), fetchMembers(), fetchRentals()]);
      if (!member) {
        throw new Error("Membre courant introuvable.");
      }

      setCurrentMember(member);
      setMembers(loadedMembers);
      setRentals(loadedRentals);
      return member;
    } catch (err) {
      setError(buildAppError({ error: err, context: "Chargement des données" }));
      return null;
    }
  }, [setError]);

  useEffect(() => {
    void (async () => {
      // Le loading plein écran ne doit s'afficher qu'au tout premier chargement.
      // Sans ce garde, un nouveau chargement démonterait AppViewRouter et ferait perdre
      // l'état local des pages (formulaires en cours de saisie, filtres...).
      const isInitialLoad = !hasLoadedOnceRef.current;
      if (isInitialLoad) setLoading(true);
      const member = await refresh();
      hasLoadedOnceRef.current = true;
      if (isInitialLoad) setLoading(false);
      onLoadedRef.current(member);
    })();
  }, [refresh, userId]);

  useEffect(() => {
    const refreshIfStale = (): void => {
      if (document.visibilityState !== "visible" || !hasLoadedOnceRef.current) return;
      if (Date.now() - lastRefreshAtRef.current < STALE_AFTER_MS) return;
      void refresh();
    };
    document.addEventListener("visibilitychange", refreshIfStale);
    return () => document.removeEventListener("visibilitychange", refreshIfStale);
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
