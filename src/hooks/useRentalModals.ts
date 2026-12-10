import { useState, useCallback, useMemo, useRef } from "react";
import type { Member, Rental, RentalStatus } from "../types";
import { useError } from "../contexts/ErrorContext";
import { useToast } from "../contexts/ToastContext";
import { createRental, updateRental, deleteRental } from "../services/apiCrud";
import { notifyPaymentToggled } from "../services/rentalNotifications";
import { TOAST_MESSAGES } from "../services/messageCatalog";
import { getRentalStatusLabel } from "../services/rentalStatus";
import { buildRentalChanges, findRentalById, formatDate, getAutoRentalPrice, requiresRevalidation } from "../utils/rentalUtils";
import { getPermissions, getRentalActionPermissions } from "../services/permissions";
import { buildAppError, buildToastErrorMessage } from "../services/appError";
import { isLocalEnv } from "../utils/env";

// ------------------------------------------------------------
// Hook
// ------------------------------------------------------------

interface UseRentalModalsOptions {
  currentMember?: Member | null;
  /** Liste à jour des locations : la fiche affichée en est toujours relue (ROADMAP DATA-02). */
  rentals?: Rental[];
  onRefresh: () => Promise<void>;
}

const NO_RENTALS: Rental[] = [];

export const useRentalModals = ({ currentMember = null, rentals = NO_RENTALS, onRefresh }: UseRentalModalsOptions) => {
  const [formOpen, setFormOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [editing, setEditing] = useState<Rental | null>(null);
  // On mémorise l'id, pas une copie : après une action et un rechargement, la fiche
  // affiche l'état à jour (ROADMAP DATA-02). Si la location disparaît, la fiche se ferme.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = useMemo(() => findRentalById(rentals, selectedId), [rentals, selectedId]);
  // Actions en cours par location : un double clic ne relance pas la mutation (ROADMAP DATA-06).
  const pendingActionsRef = useRef(new Set<string>());
  const [rentalToDelete, setRentalToDelete] = useState<Rental | null>(null);
  const [deletingRental, setDeletingRental] = useState(false);
  const { error, setError, clearError } = useError();
  const { showToast } = useToast();

  const denyAction = useCallback(
    (context: string, message: string) => {
      showToast({
        variant: "error",
        title: "Action non autorisée",
        message,
      });
      setError({
        message,
        context,
      });
    },
    [setError, showToast]
  );

  const openCreate = useCallback(
    (initialValues?: Partial<Omit<Rental, "id" | "createdAt" | "updatedAt">>) => {
      if (!getPermissions(currentMember).createLocations) {
        denyAction("Création de la location", "Vous n'avez pas les droits pour créer une location.");
        return;
      }

      if (initialValues) {
        setEditing({
          ...initialValues,
          id: "",
          createdAt: "",
          updatedAt: "",
        } as Rental);
      } else {
        setEditing(null);
      }
      clearError();
      setFormOpen(true);
    },
    [clearError, currentMember, denyAction]
  );

  const openEdit = useCallback(
    (rental: Rental) => {
      if (!getRentalActionPermissions(currentMember, rental).canEdit) {
        denyAction("Modification de la location", "Vous n'avez pas les droits pour modifier cette location.");
        return;
      }

      setDetailOpen(false);
      // Toujours partir de l'état à jour : sinon « Modifier » réécrirait un ancien état.
      setEditing(findRentalById(rentals, rental.id) ?? rental);
      clearError();
      setFormOpen(true);
    },
    [clearError, currentMember, denyAction, rentals]
  );

  const openDetail = useCallback((rental: Rental) => {
    setSelectedId(rental.id);
    setDetailOpen(true);
  }, []);

  const closeForm = useCallback(() => {
    setFormOpen(false);
    setEditing(null);
  }, []);

  const closeDetail = useCallback(() => {
    setDetailOpen(false);
    setSelectedId(null);
  }, []);

  const handleSubmit = useCallback(
    async (values: Omit<Rental, "id" | "createdAt" | "updatedAt">) => {
      try {
        if (editing && editing.id) {
          const actions = getRentalActionPermissions(currentMember, editing);
          if (!actions.canEdit) {
            denyAction("Modification de la location", "Vous n'avez pas les droits pour modifier cette location.");
            return;
          }
          if (values.status !== editing.status && !actions.canEditStatus) {
            denyAction("Modification du statut", "Vous n'avez pas les droits pour modifier le statut de cette location.");
            return;
          }
          // Décision D2 : un profil qui ne valide pas et qui déplace une location
          // confirmée la repasse en attente ; les validateurs sont notifiés.
          const mustRequeue = !actions.canEditStatus && requiresRevalidation(editing, values);
          const submittedValues = mustRequeue ? { ...values, status: "pending" as const } : values;

          // ROADMAP DATA-07 : seuls les champs modifiés partent en base, jamais le paiement.
          const changes = buildRentalChanges(editing, submittedValues);
          if (Object.keys(changes).length === 0) {
            showToast({ variant: "info", ...TOAST_MESSAGES.rental.unchanged });
            closeForm();
            return;
          }

          await updateRental(editing.id, changes, editing.status);
          showToast({
            variant: "success",
            ...(mustRequeue ? TOAST_MESSAGES.rental.requeued : TOAST_MESSAGES.rental.updated),
          });
        } else {
          const permissions = getPermissions(currentMember);
          if (!permissions.createLocations) {
            denyAction("Création de la location", "Vous n'avez pas les droits pour créer une location.");
            return;
          }

          // Les profils restreints (owner non éditeur, sub_member) doivent respecter
          // strictement les contraintes RLS côté insert.
          const createPayload = permissions.createWithAnyStatus
            ? values
            : {
                ...values,
                status: "pending" as const,
                isPaid: false,
                price: getAutoRentalPrice(values.startDate, values.endDate, values.guestCount),
                electricityCost: undefined,
                totalPrice: undefined,
                actualStartDate: undefined,
                actualEndDate: undefined,
              };

          await createRental(createPayload);
          showToast({
            variant: "success",
            ...TOAST_MESSAGES.rental.created,
          });
        }
        await onRefresh();
        closeForm();
      } catch (err) {
        const appError = buildAppError({
          error: err,
          context: editing && editing.id ? "Modification de la location" : "Création de la location",
          currentMember,
          subjectId: editing?.id,
        });
        showToast({
          variant: "error",
          title: TOAST_MESSAGES.rental.saveError.title,
          message: buildToastErrorMessage(TOAST_MESSAGES.rental.saveError.message, err),
        });
        setError(appError);
      }
    },
    [editing, currentMember, onRefresh, closeForm, setError, showToast, denyAction]
  );

  const requestDelete = useCallback((rental: Rental) => {
    setRentalToDelete(rental);
  }, []);

  const cancelDelete = useCallback(() => {
    setRentalToDelete(null);
  }, []);

  const confirmDelete = useCallback(async () => {
    if (!rentalToDelete || deletingRental) return;

    try {
      if (!getRentalActionPermissions(currentMember, rentalToDelete).canDelete) {
        denyAction("Suppression de la location", "Vous n'avez pas les droits pour supprimer cette location.");
        setRentalToDelete(null);
        return;
      }

      setDeletingRental(true);
      await deleteRental(rentalToDelete.id);
      await onRefresh();
      closeDetail();
      closeForm();
      setRentalToDelete(null);
      showToast({
        variant: "success",
        ...TOAST_MESSAGES.rental.deleted,
      });
    } catch (err) {
      const appError = buildAppError({
        error: err,
        context: "Suppression de la location",
        currentMember,
        subjectId: rentalToDelete?.id,
      });
      showToast({
        variant: "error",
        title: TOAST_MESSAGES.rental.deleteError.title,
        message: buildToastErrorMessage(TOAST_MESSAGES.rental.deleteError.message, err),
      });
      setError(appError);
    } finally {
      setDeletingRental(false);
    }
  }, [rentalToDelete, deletingRental, currentMember, onRefresh, closeDetail, closeForm, setError, showToast, denyAction]);

  const handleDelete = useCallback(
    async (rental: Rental) => {
      if (!getRentalActionPermissions(currentMember, rental).canDelete) {
        denyAction("Suppression de la location", "Vous n'avez pas les droits pour supprimer cette location.");
        return;
      }

      requestDelete(rental);
    },
    [currentMember, denyAction, requestDelete]
  );

  const handleStatusChange = useCallback(
    async (rentalId: string, newStatus: RentalStatus) => {
      let acquired = false;
      try {
        const targetRental = findRentalById(rentals, rentalId);

        if (!targetRental || !getRentalActionPermissions(currentMember, targetRental).canEditStatus) {
          denyAction("Modification du statut", "Vous n'avez pas les droits pour modifier le statut de cette location.");
          return;
        }

        // ROADMAP DATA-03 : rien à faire si le statut est déjà celui demandé, ou si une
        // action est déjà en cours sur cette location.
        if (targetRental.status === newStatus || pendingActionsRef.current.has(rentalId)) return;
        pendingActionsRef.current.add(rentalId);
        acquired = true;

        await updateRental(rentalId, { status: newStatus }, targetRental.status);
        await onRefresh();
        const statusToast = TOAST_MESSAGES.rental.statusUpdated(getRentalStatusLabel(newStatus));
        showToast({
          variant: "success",
          ...statusToast,
        });
      } catch (err) {
        const appError = buildAppError({
          error: err,
          context: "Modification du statut",
          currentMember,
          subjectId: rentalId,
        });
        showToast({
          variant: "error",
          title: TOAST_MESSAGES.rental.statusError.title,
          message: buildToastErrorMessage(TOAST_MESSAGES.rental.statusError.message, err),
        });
        setError(appError);
      } finally {
        if (acquired) pendingActionsRef.current.delete(rentalId);
      }
    },
    [rentals, currentMember, onRefresh, setError, showToast, denyAction]
  );

  const handleTogglePayment = useCallback(
    async (clickedRental: Rental) => {
      let acquired = false;
      // L'état à jour fait foi (ROADMAP DATA-02) : la carte ou la fiche peut dater.
      const rental = findRentalById(rentals, clickedRental.id) ?? clickedRental;
      try {
        if (!getRentalActionPermissions(currentMember, rental).canTogglePayment) {
          denyAction("Modification du paiement", "Vous n'avez pas les droits pour modifier le paiement de cette location.");
          return;
        }
        if (pendingActionsRef.current.has(rental.id)) return;
        pendingActionsRef.current.add(rental.id);
        acquired = true;

        const markingAsPaid = !rental.isPaid;
        const updatedNotes = markingAsPaid ? [rental.notes, `Payé le ${formatDate(new Date().toISOString())}`].filter(Boolean).join("\n") : rental.notes;
        const updated = await updateRental(rental.id, { isPaid: markingAsPaid, notes: updatedNotes });
        // Seul déclencheur hors apiCrud : même garde, pour ne pas prévenir la famille depuis un poste de dev (ROADMAP DATA-06).
        if (!isLocalEnv()) void notifyPaymentToggled(updated);
        await onRefresh();
        showToast({
          variant: "success",
          title: rental.isPaid ? "Paiement annulé" : "Paiement confirmé",
          message: rental.isPaid ? "La location est marquée comme non payée." : "La location est marquée comme payée.",
        });
      } catch (err) {
        const appError = buildAppError({
          error: err,
          context: "Modification du paiement",
          currentMember,
          subjectId: rental.id,
        });
        showToast({
          variant: "error",
          title: "Erreur paiement",
          message: buildToastErrorMessage("Impossible de modifier l'état du paiement.", err),
        });
        setError(appError);
      } finally {
        if (acquired) pendingActionsRef.current.delete(rental.id);
      }
    },
    [rentals, currentMember, onRefresh, setError, showToast, denyAction]
  );

  return {
    // State
    formOpen,
    detailOpen,
    editing,
    selected,
    rentalToDelete,
    deletingRental,
    deleteConfirmationOpen: rentalToDelete !== null,
    error,
    // Actions
    openCreate,
    openEdit,
    openDetail,
    closeForm,
    closeDetail,
    cancelDelete,
    clearError,
    // Handlers
    handleSubmit,
    handleDelete,
    confirmDelete,
    handleStatusChange,
    handleTogglePayment,
  };
};
