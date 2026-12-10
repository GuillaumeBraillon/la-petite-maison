import { useState } from "react";
import type {
  ContributionReceiptDraft,
  FinancialCategory,
  FinancialTransaction,
  FinancialTransactionInput,
  FinancialTransactionType,
  Member,
  OwnerContributionSchedule,
} from "../types";
import type { FinancialTransactionFormValues } from "../components/finances/FinancialTransactionModal";
import { useToast } from "../contexts/ToastContext";
import { useError } from "../contexts/ErrorContext";
import {
  archiveFinancialTransaction,
  createFinancialCategory,
  createFinancialTransaction,
  createOwnerContributionSchedule,
  deleteOwnerContributionSchedule,
  setFinancialCategoryActive,
  setOwnerContributionScheduleActive,
  updateFinancialCategory,
  updateFinancialTransaction,
  updateOwnerContributionSchedule,
} from "../services/apiCrud";
import { buildAppError } from "../services/appError";
import { logger } from "../services/logger";
import { TOAST_MESSAGES } from "../services/messageCatalog";

export type ScheduleFormValues = Omit<Parameters<typeof createOwnerContributionSchedule>[0], "createdByMemberId">;

interface UseFinancialMutationsOptions {
  currentMember: Member | null;
  canManage: boolean;
  /** Échéanciers qui ont déjà des versements : ils ne se suppriment pas. */
  recordedScheduleIds: Set<string>;
  refresh: () => Promise<void>;
}

/**
 * Actions de la page Finances (ROADMAP FE-06) : mouvements, catégories et échéanciers,
 * avec l'état des fenêtres d'édition. Chaque succès affiche un toast puis recharge les données ;
 * chaque échec passe par la fenêtre d'erreur (ROADMAP FE-03).
 */
export const useFinancialMutations = ({ currentMember, canManage, recordedScheduleIds, refresh }: UseFinancialMutationsOptions) => {
  const { showToast } = useToast();
  const { setError } = useError();
  const [transactionModalOpen, setTransactionModalOpen] = useState(false);
  const [transactionToEdit, setTransactionToEdit] = useState<FinancialTransaction | undefined>();
  const [contributionToRecord, setContributionToRecord] = useState<ContributionReceiptDraft | undefined>();
  const [defaultTransactionType, setDefaultTransactionType] = useState<FinancialTransactionType>("expense");
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleToEdit, setScheduleToEdit] = useState<OwnerContributionSchedule | undefined>();
  const [transactionToArchive, setTransactionToArchive] = useState<FinancialTransaction | null>(null);
  const [savingTransaction, setSavingTransaction] = useState(false);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [archivingTransaction, setArchivingTransaction] = useState(false);

  const reportError = (error: unknown, context: string): void => {
    const appError = buildAppError({ error, context, currentMember });
    logger.error(`Financial action failed (${context}):`, error);
    setError(appError);
  };

  // ------------------------------------------------------------
  // Mouvements
  // ------------------------------------------------------------

  const closeTransactionModal = (): void => {
    setTransactionModalOpen(false);
    setTransactionToEdit(undefined);
    setContributionToRecord(undefined);
  };

  const openCreateTransaction = (type: FinancialTransactionType = "expense"): void => {
    setTransactionToEdit(undefined);
    setContributionToRecord(undefined);
    setTransactionModalOpen(true);
    setDefaultTransactionType(type);
  };

  const openEditTransaction = (transaction: FinancialTransaction): void => {
    setTransactionToEdit(transaction);
    setContributionToRecord(undefined);
    setTransactionModalOpen(true);
  };

  const openReceiptForm = (contribution: ContributionReceiptDraft): void => {
    setTransactionToEdit(undefined);
    setContributionToRecord(contribution);
    setDefaultTransactionType("income");
    setTransactionModalOpen(true);
  };

  /** `closeModal = false` pour la ligne de saisie rapide de la liste. Renvoie `true` si le mouvement est enregistré. */
  const submitTransaction = async (values: FinancialTransactionFormValues, closeModal = true): Promise<boolean> => {
    if (!currentMember || !canManage) return false;
    setSavingTransaction(true);
    let saved = false;

    try {
      if (transactionToEdit) {
        await updateFinancialTransaction(transactionToEdit.id, values);
        saved = true;
        showToast({ variant: "success", ...TOAST_MESSAGES.financial.transactionUpdated });
      } else {
        const input: FinancialTransactionInput = {
          ...values,
          recordedByMemberId: currentMember.id,
          ...(contributionToRecord && {
            contributionScheduleId: contributionToRecord.scheduleId,
            contributionDueDate: contributionToRecord.dueDate,
            ownerId: contributionToRecord.ownerId,
          }),
        };
        await createFinancialTransaction(input);
        saved = true;
        showToast({ variant: "success", ...TOAST_MESSAGES.financial.transactionCreated });
      }
      if (closeModal) closeTransactionModal();
      await refresh();
      return true;
    } catch (saveError) {
      reportError(saveError, "Enregistrement d’un mouvement financier");
      return saved;
    } finally {
      setSavingTransaction(false);
    }
  };

  const archiveTransaction = async (): Promise<void> => {
    if (!transactionToArchive || !canManage) return;
    setArchivingTransaction(true);

    try {
      await archiveFinancialTransaction(transactionToArchive.id);
      setTransactionToArchive(null);
      showToast({ variant: "success", ...TOAST_MESSAGES.financial.transactionArchived });
      await refresh();
    } catch (archiveError) {
      reportError(archiveError, "Suppression d’un mouvement financier");
    } finally {
      setArchivingTransaction(false);
    }
  };

  // ------------------------------------------------------------
  // Catégories
  // ------------------------------------------------------------

  const createCategory = async (type: FinancialTransactionType, name: string): Promise<void> => {
    if (!currentMember || !canManage) return;
    try {
      await createFinancialCategory(type, name, currentMember.id);
      showToast({ variant: "success", ...TOAST_MESSAGES.financial.categoryCreated });
      await refresh();
    } catch (categoryError) {
      reportError(categoryError, "Création d’une catégorie financière");
      throw categoryError;
    }
  };

  const setCategoryActive = async (category: FinancialCategory, isActive: boolean): Promise<void> => {
    if (!canManage) return;
    try {
      await setFinancialCategoryActive(category.id, isActive);
      showToast({ variant: "success", ...TOAST_MESSAGES.financial.categoryUpdated });
      await refresh();
    } catch (categoryError) {
      reportError(categoryError, "Modification d’une catégorie financière");
    }
  };

  const updateCategory = async (category: FinancialCategory, name: string): Promise<void> => {
    if (!canManage) return;
    try {
      await updateFinancialCategory(category.id, name);
      showToast({ variant: "success", ...TOAST_MESSAGES.financial.categoryUpdated });
      await refresh();
    } catch (categoryError) {
      reportError(categoryError, "Modification d’une catégorie financière");
      throw categoryError;
    }
  };

  // ------------------------------------------------------------
  // Échéanciers de versements
  // ------------------------------------------------------------

  const openCreateSchedule = (): void => {
    setScheduleToEdit(undefined);
    setScheduleModalOpen(true);
  };

  const openEditSchedule = (schedule: OwnerContributionSchedule): void => {
    setScheduleToEdit(schedule);
    setScheduleModalOpen(true);
  };

  const closeScheduleModal = (): void => {
    setScheduleModalOpen(false);
    setScheduleToEdit(undefined);
  };

  const submitSchedule = async (values: ScheduleFormValues): Promise<void> => {
    if (!currentMember || !canManage) return;
    const isEdit = scheduleToEdit !== undefined;
    setSavingSchedule(true);
    try {
      if (scheduleToEdit) {
        await updateOwnerContributionSchedule(scheduleToEdit.id, values);
      } else {
        await createOwnerContributionSchedule({ ...values, createdByMemberId: currentMember.id });
      }
      closeScheduleModal();
      showToast({ variant: "success", ...(isEdit ? TOAST_MESSAGES.financial.scheduleUpdated : TOAST_MESSAGES.financial.scheduleCreated) });
      await refresh();
    } catch (scheduleError) {
      reportError(scheduleError, isEdit ? "Modification d’une configuration de versements" : "Création d’une configuration de versements");
    } finally {
      setSavingSchedule(false);
    }
  };

  const runScheduleAction = async (action: () => Promise<unknown>, successMessage: { title: string; message: string }, context: string): Promise<void> => {
    if (!canManage) return;
    try {
      await action();
      showToast({ variant: "success", ...successMessage });
      await refresh();
    } catch (scheduleError) {
      reportError(scheduleError, context);
      throw new Error(TOAST_MESSAGES.financial.scheduleError.message);
    }
  };

  const deactivateSchedule = (schedule: OwnerContributionSchedule): Promise<void> =>
    runScheduleAction(
      () => setOwnerContributionScheduleActive(schedule.id, false),
      TOAST_MESSAGES.financial.scheduleDeactivated,
      "Arrêt d’une configuration de versements"
    );

  const reactivateSchedule = (schedule: OwnerContributionSchedule): Promise<void> =>
    runScheduleAction(
      () => setOwnerContributionScheduleActive(schedule.id, true),
      TOAST_MESSAGES.financial.scheduleReactivated,
      "Réactivation d’une configuration de versements"
    );

  const deleteSchedule = async (schedule: OwnerContributionSchedule): Promise<void> => {
    if (recordedScheduleIds.has(schedule.id)) return;
    await runScheduleAction(
      () => deleteOwnerContributionSchedule(schedule.id),
      TOAST_MESSAGES.financial.scheduleDeleted,
      "Suppression d’une configuration de versements"
    );
  };

  return {
    transactionModal: {
      isOpen: transactionModalOpen,
      transaction: transactionToEdit,
      contribution: contributionToRecord,
      defaultType: defaultTransactionType,
      saving: savingTransaction,
      open: openCreateTransaction,
      openEdit: openEditTransaction,
      openReceipt: openReceiptForm,
      close: closeTransactionModal,
      submit: submitTransaction,
    },
    archive: {
      transaction: transactionToArchive,
      archiving: archivingTransaction,
      request: setTransactionToArchive,
      cancel: () => setTransactionToArchive(null),
      confirm: archiveTransaction,
    },
    categoryActions: { create: createCategory, update: updateCategory, setActive: setCategoryActive },
    scheduleModal: {
      isOpen: scheduleModalOpen,
      schedule: scheduleToEdit,
      saving: savingSchedule,
      openCreate: openCreateSchedule,
      openEdit: openEditSchedule,
      close: closeScheduleModal,
      submit: submitSchedule,
    },
    scheduleActions: { deactivate: deactivateSchedule, reactivate: reactivateSchedule, delete: deleteSchedule },
  };
};
