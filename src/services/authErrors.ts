import { extractErrorInfo } from "./appError";

/** Erreurs de connexion courantes de Supabase Auth, renvoyées en anglais (AUDIT M6). */
const AUTH_ERROR_MESSAGES: Record<string, string> = {
  invalid_credentials: "Email ou mot de passe incorrect.",
  email_not_confirmed: "Votre email n'est pas encore confirmé. Ouvrez le lien reçu par email.",
  user_already_exists: "Un compte existe déjà avec cet email.",
  email_exists: "Un compte existe déjà avec cet email.",
  email_address_invalid: "Cette adresse email n'est pas valide.",
  weak_password: "Ce mot de passe est trop simple. Utilisez au moins 8 caractères, avec majuscule, minuscule, chiffre et symbole.",
  same_password: "Le nouveau mot de passe doit être différent de l'ancien.",
  over_email_send_rate_limit: "Trop d'emails demandés. Réessayez dans quelques minutes.",
  over_request_rate_limit: "Trop de tentatives. Réessayez dans quelques minutes.",
  signup_disabled: "La création de compte est désactivée.",
  user_banned: "Ce compte est bloqué. Contactez un administrateur.",
  session_expired: "Votre session a expiré. Reconnectez-vous.",
  session_not_found: "Votre session a expiré. Reconnectez-vous.",
  otp_expired: "Le lien a expiré ou a déjà été utilisé. Demandez un nouveau lien.",
};

/** Message français d'une erreur Supabase Auth. Le texte d'origine est gardé quand l'erreur est inconnue. */
export const getAuthErrorMessage = (error: unknown): string => {
  const { code, message } = extractErrorInfo(error);
  const translated = code ? AUTH_ERROR_MESSAGES[code] : undefined;
  if (translated) return translated;
  // Lancée par supabase-js quand le serveur ne répond pas.
  if (error instanceof Error && error.name === "AuthRetryableFetchError") {
    return "Connexion au serveur impossible. Vérifiez votre réseau, puis réessayez.";
  }
  return `L'opération a échoué (${message.replace(/\.$/, "")}).`;
};
