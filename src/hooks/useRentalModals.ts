import { useState, useCallback, useMemo, useRef } from "react";
import type { Rental, RentalStatus } from "../types";
import { useError } from "../contexts/ErrorContext";
import { useToast } from "../contexts/ToastContext";
import { useAppDataContext } from "../contexts/AppDataContext";
import { createRental, updateRental, deleteRental } from "../services/apiCrud";
import { notifyPaymentToggled } from "../services/rentalNotifications";
import { TOAST_MESSAGES } from "../services/messageCatalog";
import { getRentalStatusLabel } from "../services/rentalStatus";
import { buildRentalChanges, findRentalById, formatDate, getAutoRentalPrice, requiresRevalidation, restrictRentalEdit } from "../utils/rentalUtils";
import { getPermissions, getRentalActionPermissions } from "../services/permissions";
import { buildAppError } from "../services/appError";
import { isLocalEnv } from "../utils/env";

// ------------------------------------------------------------
// Hook
// ------------------------------------------------------------

/**
 * Fenêtres et actions des locations (formulaire, fiche, suppression, statut, paiement).
 * Les locations viennent de `AppDataContext` : la fiche affichée en est toujours relue
 * (ROADMAP DATA-02), et chaque action remplace localement la ligne renvoyée par la base
 * au lieu de tout recharger (ROADMAP FE-06).
 */
export const useRentalModals = () => {
  const { currentMember, rentals, saveRentalLocally, removeRentalLocally } = useAppDataContext();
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
      setError({
        message,
        context,
      });
    },
    [setError]
  );

  const openCreate = useCallback(
    (initialValues?: Partial<Omit<Rental, "id" | "createdAt" | "updatedAt">>) => {
      if (!getPermissions(currentMember).createLocations) {
        denyAction("Création de la location", TOAST_MESSAGES.rental.denied.create);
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
        denyAction("Modification de la location", TOAST_MESSAGES.rental.denied.edit);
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
            denyAction("Modification de la location", TOAST_MESSAGES.rental.denied.edit);
            return;
          }
          if (values.status !== editing.status && !actions.canEditStatus) {
            denyAction("Modification du statut", TOAST_MESSAGES.rental.denied.status);
            return;
          }
          // Le formulaire recalcule aussi le total : la base refuserait toute la modification.
          const allowedValues = actions.canEditStatus ? values : restrictRentalEdit(editing, values);
          // Décision D2 : un profil qui ne valide pas et qui déplace une location
          // confirmée la repasse en attente ; les validateurs sont notifiés.
          const mustRequeue = !actions.canEditStatus && requiresRevalidation(editing, allowedValues);
          const submittedValues = mustRequeue ? { ...allowedValues, status: "pending" as const } : allowedValues;

          // ROADMAP DATA-07 : seuls les champs modifiés partent en base, jamais le paiement.
          const changes = buildRentalChanges(editing, submittedValues);
          if (Object.keys(changes).length === 0) {
            showToast({ variant: "info", ...TOAST_MESSAGES.rental.unchanged });
            closeForm();
            return;
          }

          saveRentalLocally(await updateRental(editing.id, changes, editing.status));
          showToast({
            variant: "success",
            ...(mustRequeue ? TOAST_MESSAGES.rental.requeued : TOAST_MESSAGES.rental.updated),
          });
        } else {
          const permissions = getPermissions(currentMember);
          if (!permissions.createLocations) {
            denyAction("Création de la location", TOAST_MESSAGES.rental.denied.create);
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

          saveRentalLocally(await createRental(createPayload));
          showToast({
            variant: "success",
            ...TOAST_MESSAGES.rental.created,
          });
        }
        closeForm();
      } catch (err) {
        const appError = buildAppError({
          error: err,
          context: editing && editing.id ? "Modification de la location" : "Création de la location",
          currentMember,
          subjectId: editing?.id,
        });
        setError(appError);
      }
    },
    [editing, currentMember, saveRentalLocally, closeForm, setError, showToast, denyAction]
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
        denyAction("Suppression de la location", TOAST_MESSAGES.rental.denied.delete);
        setRentalToDelete(null);
        return;
      }

      setDeletingRental(true);
      await deleteRental(rentalToDelete.id);
      removeRentalLocally(rentalToDelete.id);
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
      setError(appError);
    } finally {
      setDeletingRental(false);
    }
  }, [rentalToDelete, deletingRental, currentMember, removeRentalLocally, closeDetail, closeForm, setError, showToast, denyAction]);

  const handleDelete = useCallback(
    async (rental: Rental) => {
      if (!getRentalActionPermissions(currentMember, rental).canDelete) {
        denyAction("Suppression de la location", TOAST_MESSAGES.rental.denied.delete);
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
          denyAction("Modification du statut", TOAST_MESSAGES.rental.denied.status);
          return;
        }

        // ROADMAP DATA-03 : rien à faire si le statut est déjà celui demandé, ou si une
        // action est déjà en cours sur cette location.
        if (targetRental.status === newStatus || pendingActionsRef.current.has(rentalId)) return;
        pendingActionsRef.current.add(rentalId);
        acquired = true;

        saveRentalLocally(await updateRental(rentalId, { status: newStatus }, targetRental.status));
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
        setError(appError);
      } finally {
        if (acquired) pendingActionsRef.current.delete(rentalId);
      }
    },
    [rentals, currentMember, saveRentalLocally, setError, showToast, denyAction]
  );

  const handleTogglePayment = useCallback(
    async (clickedRental: Rental) => {
      let acquired = false;
      // L'état à jour fait foi (ROADMAP DATA-02) : la carte ou la fiche peut dater.
      const rental = findRentalById(rentals, clickedRental.id) ?? clickedRental;
      try {
        if (!getRentalActionPermissions(currentMember, rental).canTogglePayment) {
          denyAction("Modification du paiement", TOAST_MESSAGES.rental.denied.payment);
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
        saveRentalLocally(updated);
        showToast({
          variant: "success",
          ...(rental.isPaid ? TOAST_MESSAGES.rental.paymentCancelled : TOAST_MESSAGES.rental.paymentConfirmed),
        });
      } catch (err) {
        const appError = buildAppError({
          error: err,
          context: "Modification du paiement",
          currentMember,
          subjectId: rental.id,
        });
        setError(appError);
      } finally {
        if (acquired) pendingActionsRef.current.delete(rental.id);
      }
    },
    [rentals, currentMember, saveRentalLocally, setError, showToast, denyAction]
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
