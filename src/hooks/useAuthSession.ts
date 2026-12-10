import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../services/supabaseClient";
import { recordMemberLogin } from "../services/apiCrud";
import { useError } from "../contexts/ErrorContext";

/** Message lisible pour une erreur Supabase renvoyée dans le hash de l'URL (ex : lien expiré). */
const readHashError = (hash: string): string | null => {
  if (!hash.includes("error=")) return null;
  const params = new URLSearchParams(hash.substring(1));
  if (params.get("error_code") === "otp_expired") {
    return "Le lien de réinitialisation a expiré. Demande un nouveau lien.";
  }
  const errorDesc = params.get("error_description");
  return errorDesc ? decodeURIComponent(errorDesc) : "Une erreur est survenue lors de l'authentification.";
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
  const { setError } = useError();

  useEffect(() => {
    const errorFromHash = readHashError(window.location.hash);
    if (errorFromHash) {
      setHashError(errorFromHash);
      // Nettoyer le hash pour éviter de le traiter à nouveau
      window.history.replaceState(null, "", window.location.pathname);
    }

    const updateLastLogin = async (sess: Session | null): Promise<void> => {
      if (!sess?.user) return;
      try {
        await recordMemberLogin(sess.user);
      } catch (err) {
        setError({
          message: err instanceof Error ? err.message : String(err),
          context: "Mise à jour de la dernière connexion",
        });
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
  }, [setError]);

  return { session, authLoading, recoveryMode, exitRecoveryMode: () => setRecoveryMode(false), hashError };
};
