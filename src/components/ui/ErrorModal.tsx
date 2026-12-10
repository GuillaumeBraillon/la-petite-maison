import { useEffect, useId, useRef } from "react";
import { AlertTriangle } from "lucide-react";
import type { ErrorModalProps } from "../../componentProps";
import { ErrorShareButton } from "./ErrorShareButton";
import { isTopModal, openModalCount, pushModal } from "./modalStack";

// ------------------------------------------------------------
// ErrorModal — la seule fenêtre d'erreur de l'application (ROADMAP FE-03)
// ------------------------------------------------------------

/**
 * Une erreur = une fenêtre, avec un message simple et un gros bouton
 * « Envoyer l'erreur » qui ouvre le partage du téléphone (SMS, WhatsApp, email…)
 * ou copie le rapport complet. Les détails techniques restent repliés.
 */
export const ErrorModal = ({ error, onClose }: ErrorModalProps) => {
  const modalId = useId();
  const titleId = `${modalId}-title`;
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Au-dessus d'un formulaire ouvert : prend la tête de la pile (Escape, focus).
  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const removeFromStack = pushModal(modalId);
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector<HTMLElement>("button")?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isTopModal(modalId)) {
        event.stopPropagation();
        onCloseRef.current();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      removeFromStack();
      if (openModalCount() === 0) document.body.style.overflow = "";
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [modalId]);

  const hasTechnicalDetails = Boolean(error.code || typeof error.status === "number" || error.details || error.hint || error.operationId);

  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby={titleId} className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />

      <div ref={panelRef} className="relative bg-white rounded-2xl shadow-xl p-6 w-full max-w-md">
        <div className="flex flex-col items-center text-center gap-3">
          <div className="flex items-center justify-center w-12 h-12 rounded-full bg-red-100">
            <AlertTriangle className="text-red-600" size={24} aria-hidden="true" />
          </div>

          <h2 id={titleId} className="text-lg font-semibold text-gray-900">
            Oups, ça n&apos;a pas marché
          </h2>

          {error.context && <p className="text-sm font-medium text-gray-800">{error.context}</p>}
          <p className="text-sm text-gray-600 break-words">{error.message}</p>

          <p className="text-sm text-gray-700">
            Pour signaler le problème, appuyez sur <strong>« Envoyer l&apos;erreur »</strong> et envoyez le message à l&apos;administrateur (SMS, WhatsApp,
            email…).
          </p>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          <ErrorShareButton error={error} />
          <button
            type="button"
            onClick={onClose}
            className="w-full px-4 py-2 rounded-lg font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors"
          >
            Fermer
          </button>
        </div>

        {hasTechnicalDetails && (
          <details className="mt-4 text-xs text-gray-500">
            <summary className="cursor-pointer select-none">Détails techniques</summary>
            <div className="mt-2 flex flex-col gap-1 break-words">
              {error.code && <p className="font-mono">Code : {error.code}</p>}
              {typeof error.status === "number" && <p className="font-mono">Statut : {error.status}</p>}
              {error.details && <p>Détails : {error.details}</p>}
              {error.hint && <p>Indice : {error.hint}</p>}
              {error.operationId && <p className="break-all">Réf : {error.operationId}</p>}
              {error.timestamp && <p>{new Date(error.timestamp).toLocaleString("fr-FR")}</p>}
            </div>
          </details>
        )}
      </div>
    </div>
  );
};
