import { useState } from "react";
import { supabase } from "../../services/supabaseClient";
import { getAuthErrorMessage } from "../../services/authErrors";
import { LoginView } from "./LoginView";

interface LoginScreenProps {
  error?: string | null;
}

export const LoginScreen = ({ error }: LoginScreenProps) => {
  const [googleLoading, setGoogleLoading] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);
  const [signUpLoading, setSignUpLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginInfo, setLoginInfo] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setLoginInfo(null);
    setLoginError(null);
    setGoogleLoading(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
    });
    if (error) {
      setLoginError(getAuthErrorMessage(error));
    }
    setGoogleLoading(false);
  };

  const handleEmailLogin = async (email: string, password: string) => {
    setLoginInfo(null);
    setLoginError(null);
    setEmailLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) {
      setLoginError(getAuthErrorMessage(error));
    }
    setEmailLoading(false);
  };

  const handleSignUp = async (email: string, password: string): Promise<boolean> => {
    setLoginInfo(null);
    setLoginError(null);
    if (!email || !password) {
      setLoginError("Email et mot de passe requis.");
      return false;
    }
    setSignUpLoading(true);
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin,
      },
    });
    if (error) {
      setLoginError(getAuthErrorMessage(error));
    } else {
      setLoginInfo("Compte créé. Vérifiez vos emails pour confirmer l'inscription.");
    }
    setSignUpLoading(false);
    return !error;
  };

  const handleResetPassword = async (email: string) => {
    setLoginInfo(null);
    setLoginError(null);
    if (!email) {
      setLoginError("Saisissez votre email pour réinitialiser le mot de passe.");
      return;
    }
    setResetLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    if (error) {
      setLoginError(getAuthErrorMessage(error));
    } else {
      setLoginInfo("Email de réinitialisation envoyé.");
    }
    setResetLoading(false);
  };

  return (
    <LoginView
      onLoginGoogle={handleGoogleLogin}
      onLoginEmail={handleEmailLogin}
      onSignUp={handleSignUp}
      onResetPassword={handleResetPassword}
      loadingGoogle={googleLoading}
      loadingEmail={emailLoading}
      loadingSignUp={signUpLoading}
      loadingReset={resetLoading}
      error={loginError ?? error}
      info={loginInfo}
    />
  );
};
