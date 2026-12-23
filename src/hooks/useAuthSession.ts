import { useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../services/supabaseClient";
import { recordMemberLogin } from "../services/apiCrud";
import { getAuthErrorMessage } from "../services/authErrors";
import { logger } from "../services/logger";

/** Délai minimal entre deux enregistrements de la dernière connexion d'un même compte. */
const LAST_LOGIN_INTERVAL_MS = 60 * 60 * 1000;

/** Message lisible pour une erreur Supabase renvoyée dans le hash de l'URL (ex : lien expiré). */
const readHashError = (hash: string): string | null => {
  if (!hash.includes("error=")) return null;
  const params = new URLSearchParams(hash.substring(1));
  const code = params.get("error_code") ?? undefined;
  const message = params.get("error_description") ?? undefined;
  return code || message ? getAuthErrorMessage({ code, message }) : "Une erreur est survenue lors de l'authentification.";
};

/**
 * Session Supabase de l'utilisateur : chargement initial, changements de connexion,
 * mode « nouveau mot de passe » et enregistrement de la dernière connexion.
 */
export const useAuthSession = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [hashError, setHashError] = useState<string | null>(null);
  const lastLoginRef = useRef<{ userId: string; recordedAt: number } | null>(null);

  useEffect(() => {
    const errorFromHash = readHashError(window.location.hash);
    if (errorFromHash) {
      setHashError(errorFromHash);
      // Nettoyer le hash pour éviter de le traiter à nouveau
      window.history.replaceState(null, "", window.location.pathname);
    }

    const updateLastLogin = async (sess: Session | null): Promise<void> => {
      if (!sess?.user) return;
      // Supabase annonce la même connexion plusieurs fois : au démarrage, puis à chaque retour sur l'onglet (AUDIT M3).
      const previous = lastLoginRef.current;
      if (previous?.userId === sess.user.id && Date.now() - previous.recordedAt < LAST_LOGIN_INTERVAL_MS) return;
      lastLoginRef.current = { userId: sess.user.id, recordedAt: Date.now() };
      try {
        await recordMemberLogin(sess.user);
      } catch (err) {
        lastLoginRef.current = null;
        // Sans conséquence pour l'utilisateur : pas de fenêtre d'erreur, surtout hors ligne (AUDIT I8).
        logger.error("Mise à jour de la dernière connexion :", err);
      }
    };

    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
      void updateLastLogin(data.session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === "SIGNED_IN") {
        void updateLastLogin(s);
      }
      if (event === "PASSWORD_RECOVERY") {
        setRecoveryMode(true);
      }
      if (event === "SIGNED_OUT") {
        setRecoveryMode(false);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  return { session, authLoading, recoveryMode, exitRecoveryMode: () => setRecoveryMode(false), hashError };
};
