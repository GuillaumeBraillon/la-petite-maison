import { supabase } from "./supabaseClient";
import { getAuthErrorMessage } from "./authErrors";
import { releasePushOnThisDevice } from "./pushNotifications";

export const signOut = async (): Promise<void> => {
  await releasePushOnThisDevice();
  await supabase.auth.signOut();
};

/** Nouveau mot de passe après un lien de réinitialisation. Renvoie le message d'erreur, ou `null`. */
export const updatePassword = async (password: string): Promise<string | null> => {
  const { error } = await supabase.auth.updateUser({ password });
  return error ? getAuthErrorMessage(error) : null;
};
