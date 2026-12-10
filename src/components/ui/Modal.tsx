import { useEffect, useId, useRef } from "react";
import type { ModalProps } from "../../componentProps";
import { X } from "lucide-react";
import { getFocusableElements, isTopModal, openModalCount, pushModal } from "./modalStack";

// ------------------------------------------------------------
// Size map
// ------------------------------------------------------------

const sizeClasses = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-2xl",
};

// ------------------------------------------------------------
// Component
// ------------------------------------------------------------

export const Modal = ({ isOpen, onClose, title, children, footer, size = "md" }: ModalProps) => {
  // ROADMAP A11Y-01 : id unique (deux modales peuvent être empilées), Escape ne ferme que
  // la modale du dessus, focus gardé dans la modale puis rendu à l'élément d'origine.
  const modalId = useId();
  const titleId = `${modalId}-title`;
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;

    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const removeFromStack = pushModal(modalId);
    document.body.style.overflow = "hidden";

    // Focus initial : un champ marqué autoFocus l'a peut-être déjà pris ; sinon le premier élément.
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) {
      (getFocusableElements(panel)[0] ?? panel).focus();
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isTopModal(modalId)) return;
      if (event.key === "Escape") {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = getFocusableElements(panelRef.current);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !panelRef.current.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !panelRef.current.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      removeFromStack();
      // Le défilement reste bloqué tant qu'une autre modale est ouverte.
      if (openModalCount() === 0) document.body.style.overflow = "";
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [isOpen, modalId]);

  if (!isOpen) return null;

  return (
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />

      {/* Panel */}
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`relative bg-white rounded-2xl shadow-xl w-full ${sizeClasses[size]} flex flex-col max-h-[90vh] focus:outline-none`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-100">
          <h2 id={titleId} className="text-base font-semibold text-gray-900">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="text-gray-400 hover:text-gray-600 transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-4 sm:px-6 py-4 flex-1">{children}</div>

        {/* Footer */}
        {footer && <div className="px-4 sm:px-6 py-4 border-t border-gray-100 flex flex-col sm:flex-row sm:justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
};
