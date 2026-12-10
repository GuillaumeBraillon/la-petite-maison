import { useCallback, useEffect, useRef, useState } from "react";
import type { AppError, FinancialCategory, FinancialTransaction, Member, OwnerContributionSchedule } from "../types";
import { fetchFinancialCategories, fetchFinancialTransactions, fetchOwnerContributionSchedules } from "../services/api";
import { buildAppError } from "../services/appError";
import { useError } from "../contexts/ErrorContext";
import { logger } from "../services/logger";

interface UseFinancialsResult {
  categories: FinancialCategory[];
  transactions: FinancialTransaction[];
  schedules: OwnerContributionSchedule[];
  loading: boolean;
  error: AppError | null;
  refresh: () => Promise<void>;
}

export const useFinancials = (currentMember: Member | null): UseFinancialsResult => {
  const [categories, setCategories] = useState<FinancialCategory[]>([]);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [schedules, setSchedules] = useState<OwnerContributionSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppError | null>(null);
  const { setError: setGlobalError } = useError();
  // ROADMAP FE-01 : `currentMember` est recréé à chaque rechargement d'App (et au
  // rafraîchissement du jeton). Il ne sert qu'au contexte d'erreur : on le lit dans
  // une ref, pour que `refresh` reste stable et ne relance pas le chargement.
  const currentMemberRef = useRef(currentMember);
  currentMemberRef.current = currentMember;
  const hasLoadedRef = useRef(false);

  const refresh = useCallback(async (): Promise<void> => {
    // Écran de chargement au premier chargement seulement : ensuite, on garde la page
    // affichée (onglet, saisie, historique ouvert) pendant que les données se rechargent.
    if (!hasLoadedRef.current) setLoading(true);

    try {
      const [loadedCategories, loadedTransactions, loadedSchedules] = await Promise.all([
        fetchFinancialCategories(),
        fetchFinancialTransactions(),
        fetchOwnerContributionSchedules(),
      ]);
      setCategories(loadedCategories);
      setTransactions(loadedTransactions);
      setSchedules(loadedSchedules);
      setError(null);
      hasLoadedRef.current = true;
    } catch (loadError) {
      const appError = buildAppError({
        error: loadError,
        context: "Chargement des finances",
        currentMember: currentMemberRef.current,
      });
      logger.error("Failed to load financial data:", loadError);
      setError(appError);
      setGlobalError(appError);
    } finally {
      setLoading(false);
    }
  }, [setGlobalError]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { categories, transactions, schedules, loading, error, refresh };
};
