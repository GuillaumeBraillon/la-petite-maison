import { useMemo, useState } from "react";
import type { FinancialTransactionFilters } from "../types";
import { useFinancials } from "../hooks/useFinancials";
import { useAppDataContext } from "../contexts/AppDataContext";
import { useFinancialMutations } from "../hooks/useFinancialMutations";
import {
  calculateFinancialSummary,
  calculateYearlyBreakdown,
  getExpectedContributions,
  getLatestReceivedDueDates,
  getProjectedRentals,
  isInPeriod,
} from "../services/financialCalculations";
import { getPermissions } from "../services/permissions";
import { findFinancialCategoryByCode } from "../services/financialCategories";
import { getAvailableYears, getPeriodLabel, shiftPeriod } from "../utils/financialPeriod";
import { getTransactionBudgetDates } from "../utils/rentalBudget";
import { getParisTodayString } from "../utils/parisDate";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { ErrorDisplay } from "../components/ui/ErrorDisplay";
import { LoadingScreen } from "../components/ui/LoadingScreen";
import { FinancialCategoryManagement } from "../components/finances/FinancialCategoryManagement";
import { FinancialMovementsTab } from "../components/finances/FinancialMovementsTab";
import { FinancialPeriodSelector, type FinancialPeriodMode } from "../components/finances/FinancialPeriodSelector";
import { FinancialSummaryCards } from "../components/finances/FinancialSummaryCards";
import { FinancialTabs, type FinancialTabId } from "../components/finances/FinancialTabs";
import { FinancialTransactionModal } from "../components/finances/FinancialTransactionModal";
import { FinancialYearBreakdown } from "../components/finances/FinancialYearBreakdown";
import { OwnerContributionScheduleModal } from "../components/finances/OwnerContributionScheduleModal";
import { OwnerContributionSection } from "../components/finances/OwnerContributionSection";
import { ProjectedRentalList } from "../components/finances/ProjectedRentalList";
import { UndatedTransactionsNotice } from "../components/finances/UndatedTransactionsNotice";

interface FinancialsPageProps {
  onOpenRental: (rentalId: string) => void;
}

const ALL_TRANSACTIONS: FinancialTransactionFilters = { type: "all", categoryId: "all", ownerId: "all" };

export const FinancialsPage = ({ onOpenRental }: FinancialsPageProps) => {
  const { members, rentals, currentMember } = useAppDataContext();
  const { categories, transactions, schedules, loading, error, refresh } = useFinancials(currentMember);
  const permissions = getPermissions(currentMember);
  const canManage = permissions.manageFinances;
  const today = getParisTodayString();
  const currentYear = Number(today.slice(0, 4));
  const currentMonth = Number(today.slice(5, 7));
  const [mode, setMode] = useState<FinancialPeriodMode>("year");
  const [activeTab, setActiveTab] = useState<FinancialTabId>("summary");
  // Les filtres vivent ici pour survivre aux changements d'onglet.
  const [transactionFilters, setTransactionFilters] = useState<FinancialTransactionFilters>(ALL_TRANSACTIONS);
  const [year, setYear] = useState(currentYear);
  const [month, setMonth] = useState(currentMonth);
  const selectedMonth = mode === "month" ? month : undefined;

  const availableYears = useMemo(
    () =>
      getAvailableYears(
        [
          ...transactions.flatMap((transaction) => (transaction.transactionDate ? [transaction.transactionDate] : [])),
          ...rentals.flatMap((rental) => [rental.startDate, rental.endDate]),
          ...schedules.flatMap((schedule) => [schedule.startDate, schedule.endDate]),
        ],
        currentYear,
        year
      ),
    [currentYear, rentals, schedules, transactions, year]
  );

  const activeTransactions = useMemo(() => transactions.filter((transaction) => !transaction.voidedAt), [transactions]);
  const rentalById = useMemo(() => new Map(rentals.map((rental) => [rental.id, rental])), [rentals]);
  // ROADMAP FIN-05 : sans date, un mouvement n'entre dans aucune période ; on le signale.
  const undatedTransactions = useMemo(
    () => activeTransactions.filter((transaction) => getTransactionBudgetDates(transaction, rentalById).length === 0),
    [activeTransactions, rentalById]
  );
  const expectedContributions = useMemo(
    () => getExpectedContributions(schedules, activeTransactions, year, selectedMonth),
    [activeTransactions, schedules, selectedMonth, year]
  );
  const summary = useMemo(
    () => calculateFinancialSummary(activeTransactions, expectedContributions, rentals, year, selectedMonth),
    [activeTransactions, expectedContributions, rentals, selectedMonth, year]
  );
  const yearBreakdown = useMemo(() => calculateYearlyBreakdown(activeTransactions, schedules, rentals, year), [activeTransactions, rentals, schedules, year]);
  const projectedRentals = useMemo(() => getProjectedRentals(rentals, year, selectedMonth), [rentals, selectedMonth, year]);
  const periodTransactions = useMemo(
    () => activeTransactions.filter((transaction) => getTransactionBudgetDates(transaction, rentalById).some((date) => isInPeriod(date, year, selectedMonth))),
    [activeTransactions, rentalById, selectedMonth, year]
  );
  const historicalTransactions = useMemo(() => transactions.filter((transaction) => transaction.voidedAt), [transactions]);
  const recordedScheduleIds = useMemo(
    () => new Set(transactions.flatMap((transaction) => (transaction.contributionScheduleId ? [transaction.contributionScheduleId] : []))),
    [transactions]
  );
  const latestReceivedDueDates = useMemo(() => getLatestReceivedDueDates(transactions), [transactions]);
  const owners = useMemo(() => members.filter((member) => member.role === "owner" && member.isAllowed), [members]);
  const transactionOwners = useMemo(() => members.filter((member) => member.role === "owner"), [members]);
  const contributionCategoryId = useMemo(() => findFinancialCategoryByCode(categories, "owner_contributions")?.id, [categories]);

  const { transactionModal, archive, categoryActions, scheduleModal, scheduleActions } = useFinancialMutations({
    currentMember,
    canManage,
    recordedScheduleIds,
    refresh,
  });

  const changePeriod = (increment: -1 | 1): void => {
    const next = shiftPeriod(year, month, mode, increment);
    setYear(next.year);
    setMonth(next.month);
  };

  const changeToToday = (): void => {
    setYear(currentYear);
    setMonth(currentMonth);
  };

  if (!permissions.viewFinances) {
    return (
      <Card>
        <h1 className="text-xl font-semibold text-gray-900">Finances</h1>
        <p className="mt-2 text-sm text-gray-600">Cette page est réservée aux propriétaires et aux administrateurs.</p>
      </Card>
    );
  }

  if (loading) return <LoadingScreen />;

  const periodLabel = getPeriodLabel(year, month, mode);
  const isCurrentPeriod = year === currentYear && (mode === "year" || month === currentMonth);
  // Les paiements de location sont créés par le trigger, jamais saisis à la main.
  const manualCategories = categories.filter((category) => category.isActive && category.code !== "rentals");

  const renderPanel = (tab: FinancialTabId) => {
    switch (tab) {
      case "summary":
        return (
          <>
            <FinancialSummaryCards summary={summary} periodLabel={periodLabel} />
            <UndatedTransactionsNotice transactions={undatedTransactions} />
            <FinancialYearBreakdown
              months={yearBreakdown}
              selectedMonth={selectedMonth}
              onSelectMonth={(monthToShow) => {
                setMonth(monthToShow);
                setMode("month");
              }}
            />
            <ProjectedRentalList projectedRentals={projectedRentals} members={members} />
          </>
        );
      case "movements":
        return (
          <FinancialMovementsTab
            periodLabel={periodLabel}
            periodTransactions={periodTransactions}
            historicalTransactions={historicalTransactions}
            filters={transactionFilters}
            onFiltersChange={setTransactionFilters}
            categories={categories}
            manualCategories={manualCategories}
            owners={owners}
            filterOwners={transactionOwners}
            rentals={rentals}
            members={members}
            today={today}
            canManage={canManage}
            saving={transactionModal.saving}
            onCreate={() => transactionModal.open()}
            onQuickCreate={(values) => transactionModal.submit(values, false)}
            onEdit={transactionModal.openEdit}
            onArchive={archive.request}
            onOpenRental={onOpenRental}
          />
        );
      case "contributions":
        return (
          <OwnerContributionSection
            schedules={schedules}
            occurrences={expectedContributions}
            currentMonth={today.slice(0, 7)}
            recordedScheduleIds={recordedScheduleIds}
            members={members}
            canManage={canManage}
            onCreateSchedule={scheduleModal.openCreate}
            onEditSchedule={scheduleModal.openEdit}
            onDeleteSchedule={scheduleActions.delete}
            onReactivateSchedule={scheduleActions.reactivate}
            onDeactivateSchedule={scheduleActions.deactivate}
            onRecordReceipt={(contribution) =>
              transactionModal.openReceipt({
                scheduleId: contribution.scheduleId,
                dueDate: contribution.dueDate,
                amount: contribution.amount,
                ownerId: contribution.ownerId,
              })
            }
          />
        );
      case "categories":
        return (
          <FinancialCategoryManagement
            categories={categories}
            canManage={canManage}
            onCreate={categoryActions.create}
            onUpdate={categoryActions.update}
            onSetActive={categoryActions.setActive}
          />
        );
    }
  };

  return (
    <div className="w-full min-w-0 max-w-full space-y-6">
      <header>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Finances de la maison</h1>
          <p className="mt-1 text-sm text-gray-600">
            Consultez les entrées et sorties d’argent, sans confondre les locations à venir avec les paiements reçus.
          </p>
        </div>
      </header>

      {error && (
        <div className="space-y-3">
          <ErrorDisplay error={error} />
          <Button type="button" variant="secondary" onClick={() => void refresh()}>
            Réessayer
          </Button>
        </div>
      )}

      <FinancialPeriodSelector
        mode={mode}
        year={year}
        month={month}
        years={availableYears}
        onModeChange={setMode}
        onYearChange={setYear}
        onMonthChange={setMonth}
        onPrevious={() => changePeriod(-1)}
        onNext={() => changePeriod(1)}
        onToday={changeToToday}
        isCurrentPeriod={isCurrentPeriod}
      />

      <FinancialTabs activeTab={activeTab} onChange={setActiveTab} renderPanel={renderPanel} />

      <FinancialTransactionModal
        isOpen={transactionModal.isOpen}
        transaction={transactionModal.transaction}
        defaultType={transactionModal.defaultType}
        defaultDate={today}
        initialAmount={transactionModal.contribution?.amount}
        initialCategoryId={transactionModal.contribution ? contributionCategoryId : undefined}
        owners={transactionOwners}
        contributionLink={transactionModal.contribution}
        categories={categories.filter((category) => category.code !== "rentals")}
        saving={transactionModal.saving}
        onClose={transactionModal.close}
        onSubmit={async (values) => {
          await transactionModal.submit(values);
        }}
      />

      <OwnerContributionScheduleModal
        isOpen={scheduleModal.isOpen}
        owners={owners}
        saving={scheduleModal.saving}
        currentYear={year}
        schedule={scheduleModal.schedule}
        latestReceivedDueDate={scheduleModal.schedule ? latestReceivedDueDates.get(scheduleModal.schedule.id) : undefined}
        onClose={scheduleModal.close}
        onSubmit={scheduleModal.submit}
      />

      <ConfirmDialog
        isOpen={archive.transaction !== null}
        title="Supprimer ce mouvement ?"
        message="Le mouvement sera retiré des soldes et conservé dans l’historique."
        confirmLabel="Supprimer"
        onConfirm={() => void archive.confirm()}
        onCancel={archive.cancel}
        loading={archive.archiving}
      />
    </div>
  );
};
