import { useState } from "react";
import { updatePassword } from "../../services/authService";
import { ResetPasswordView } from "./ResetPasswordView";

interface PasswordRecoveryProps {
  onContinue: () => void;
}

/** Choix d'un nouveau mot de passe après un lien de réinitialisation. */
export const PasswordRecovery = ({ onContinue }: PasswordRecoveryProps) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (password: string): Promise<void> => {
    setError(null);
    setSuccess(null);
    setLoading(true);
    const errorMessage = await updatePassword(password);
    if (errorMessage) {
      setError(errorMessage);
    } else {
      setSuccess("Mot de passe mis à jour.");
    }
    setLoading(false);
  };

  return <ResetPasswordView onSubmit={handleSubmit} onContinue={onContinue} loading={loading} error={error} success={success} />;
};
