import { LayoutGrid, PlusCircle, Table2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { RentalStatusFilter, RentalPaymentFilter, RentalViewMode } from "../types";
import type { RentalsPageProps } from "../componentProps";
import { useAppDataContext } from "../contexts/AppDataContext";
import { getPermissions, getRentalActionPermissions } from "../services/permissions";
import { useError } from "../contexts/ErrorContext";
import { useCreateSubMember } from "../hooks/useCreateSubMember";
import { RentalList } from "../components/rentals/RentalList";
import { RentalDialogs } from "../components/rentals/RentalDialogs";
import { FilterBar } from "../components/ui/FilterBar";
import { RENTAL_STATUS_LIST, getRentalStatusLabel } from "../services/rentalStatus";
import { getRentalYear, getRentalYearOptions, sortRentalsMostRecentFirst } from "../utils/rentalUtils";
import { toParisDateString } from "../utils/parisDate";
import { Button } from "../components/ui/Button";
import { useRentalModals } from "../hooks/useRentalModals";
import { useRentalsViewMode } from "../hooks/useRentalsViewMode";
import { ViewModeToggle, type ViewModeOption } from "../components/ui/ViewModeToggle";

const VIEW_MODE_OPTIONS: ViewModeOption<RentalViewMode>[] = [
  { value: "cards", label: "Cartes", icon: <LayoutGrid size={16} aria-hidden="true" /> },
  { value: "table", label: "Tableau", icon: <Table2 size={16} aria-hidden="true" /> },
];

// ------------------------------------------------------------
// Page
// ------------------------------------------------------------

export const RentalsPage = ({
  initialStatusFilter,
  initialOwnerFilter,
  initialPaymentFilter,
  initialYearFilter,
  initialRentalIdToOpen,
  onInitialRentalOpenHandled,
}: RentalsPageProps) => {
  const { rentals, members, currentMember: contextMember } = useAppDataContext();
  const currentMember = contextMember ?? undefined;
  const handleCreateSubMember = useCreateSubMember();
  const {
    formOpen,
    detailOpen,
    editing,
    selected,
    rentalToDelete,
    deletingRental,
    deleteConfirmationOpen,
    openCreate,
    openEdit,
    openDetail,
    closeForm,
    closeDetail,
    cancelDelete,
    handleSubmit,
    handleDelete,
    confirmDelete,
    handleStatusChange,
    handleTogglePayment,
  } = useRentalModals();

  const permissions = getPermissions(currentMember ?? null);
  const selectedRentalActions = selected ? getRentalActionPermissions(currentMember ?? null, selected) : null;
  const editingRentalActions = editing && editing.id ? getRentalActionPermissions(currentMember ?? null, editing) : null;
  const { setError: setGlobalError } = useError();

  useEffect(() => {
    if (!initialRentalIdToOpen) return;
    const rentalToOpen = rentals.find((rental) => rental.id === initialRentalIdToOpen);

    if (!rentalToOpen) {
      setGlobalError({
        message: "Cette location n’est plus disponible.",
        context: "Ouverture d’une location depuis les finances",
      });
      onInitialRentalOpenHandled?.(initialRentalIdToOpen);
      return;
    }

    openDetail(rentalToOpen);
    onInitialRentalOpenHandled?.(initialRentalIdToOpen);
  }, [initialRentalIdToOpen, onInitialRentalOpenHandled, openDetail, rentals, setGlobalError]);

  // Filters
  type StatusFilter = RentalStatusFilter;
  type OwnerFilter = "all" | string;
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(initialStatusFilter ?? "all");
  const [paymentFilter, setPaymentFilter] = useState<RentalPaymentFilter>(initialPaymentFilter ?? "all");
  const [viewMode, setViewMode] = useRentalsViewMode();
  // Année en cours par défaut. Le tableau de bord transmet l'année de ses compteurs (AUDIT M9). Un autre
  // filtre demandé sans année (email, paiements en attente) montre toutes les années, pour ne pas cacher
  // par exemple une demande de l'année suivante.
  const currentYear = Number((toParisDateString(new Date().toISOString()) ?? "").slice(0, 4)) || new Date().getFullYear();
  const defaultYearFilter = String(currentYear);
  const hasInitialFilter = (initialStatusFilter ?? "all") !== "all" || (initialPaymentFilter ?? "all") !== "all";
  const requestedYearFilter = initialYearFilter !== undefined ? String(initialYearFilter) : hasInitialFilter ? "all" : defaultYearFilter;
  const [yearFilter, setYearFilter] = useState<string>(requestedYearFilter);

  useEffect(() => {
    setYearFilter(requestedYearFilter);
  }, [requestedYearFilter]);

  useEffect(() => {
    if (initialStatusFilter !== undefined) setStatusFilter(initialStatusFilter);
  }, [initialStatusFilter]);

  useEffect(() => {
    if (initialPaymentFilter !== undefined) setPaymentFilter(initialPaymentFilter);
  }, [initialPaymentFilter]);

  const defaultOwnerFilter = (): OwnerFilter => {
    if (!currentMember) return "all";
    if (currentMember.role === "owner") return currentMember.isEditor ? "all" : currentMember.id;
    if (currentMember.role === "sub_member" && currentMember.ownerId) return currentMember.ownerId;
    return "all";
  };
  // ROADMAP FE-02 : une valeur simple, pas l'objet `currentMember`, recréé à chaque
  // rechargement des données : sinon le filtre choisi se réinitialisait après chaque action.
  const defaultFilter = defaultOwnerFilter();
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilter>(
    initialOwnerFilter !== undefined && initialOwnerFilter !== "all" ? initialOwnerFilter : defaultFilter
  );

  useEffect(() => {
    if (initialOwnerFilter !== undefined && initialOwnerFilter !== "all") {
      setOwnerFilter(initialOwnerFilter);
    } else {
      setOwnerFilter(defaultFilter);
    }
  }, [initialOwnerFilter, defaultFilter]);

  const ownerOptions = [{ value: "all", label: "Tous propriétaires" }].concat(
    members
      .filter((m) => m.role === "owner")
      .map((m) => ({
        value: m.id,
        label: m.label || `${m.firstName} ${m.lastName}`,
      }))
  );

  const yearOptions = useMemo(
    () =>
      [{ value: "all", label: "Toutes années" }].concat(
        getRentalYearOptions(rentals, currentYear).map((year) => ({ value: String(year), label: String(year) }))
      ),
    [rentals, currentYear]
  );
  const sortedRentals = useMemo(() => sortRentalsMostRecentFirst(rentals), [rentals]);

  const filteredRentals = sortedRentals.filter((r) => {
    if (yearFilter !== "all" && String(getRentalYear(r)) !== yearFilter) return false;
    if (statusFilter !== "all" && r.status !== statusFilter) return false;
    if (ownerFilter !== "all" && r.ownerId !== ownerFilter) return false;
    if (paymentFilter === "paid" && !(r.status === "completed" && r.isPaid)) return false;
    if (paymentFilter === "unpaid" && !(r.status === "completed" && !r.isPaid)) return false;
    return true;
  });

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Locations</h1>
          <p className="text-sm text-gray-500 mt-1">
            {filteredRentals.length} location{filteredRentals.length !== 1 ? "s" : ""}
            {filteredRentals.length !== rentals.length && ` sur ${rentals.length}`}
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <ViewModeToggle label="Affichage des locations" value={viewMode} options={VIEW_MODE_OPTIONS} onChange={setViewMode} className="w-full sm:w-auto" />
          {permissions.createLocations && (
            <Button onClick={() => openCreate()} className="w-full sm:w-auto">
              <PlusCircle size={16} /> Nouvelle location
            </Button>
          )}
        </div>
      </div>

      <FilterBar
        controls={[
          {
            id: "year",
            label: "Année",
            type: "select",
            value: yearFilter,
            options: yearOptions,
            onChange: (v: string) => setYearFilter(v),
          },
          {
            id: "status",
            label: "Statut",
            type: "select",
            value: statusFilter,
            options: [
              { value: "all", label: "Tous statuts" },
              ...RENTAL_STATUS_LIST.map((s) => ({
                value: s,
                label: getRentalStatusLabel(s),
              })),
            ],
            onChange: (v: string) => setStatusFilter(v as StatusFilter),
          },
          {
            id: "owner",
            label: "Propriétaire",
            type: "select",
            value: ownerFilter,
            options: ownerOptions,
            onChange: (v: string) => setOwnerFilter(v as OwnerFilter),
          },
          {
            id: "payment",
            label: "Paiement",
            type: "select",
            value: paymentFilter,
            options: [
              { value: "all", label: "Tous paiements" },
              { value: "paid", label: "Payé" },
              { value: "unpaid", label: "Non payé" },
            ],
            onChange: (v: string) => setPaymentFilter(v as RentalPaymentFilter),
          },
        ]}
        onReset={() => {
          setYearFilter(defaultYearFilter);
          setStatusFilter("all");
          setOwnerFilter(defaultOwnerFilter());
          setPaymentFilter("all");
        }}
      />

      <RentalList
        rentals={filteredRentals}
        members={members}
        currentMember={currentMember}
        viewMode={viewMode}
        onClick={openDetail}
        onEdit={openEdit}
        onDelete={handleDelete}
        onTogglePayment={handleTogglePayment}
      />
      <RentalDialogs
        members={members}
        rentals={rentals}
        currentMember={currentMember}
        formOpen={formOpen}
        detailOpen={detailOpen}
        editing={editing}
        selected={selected}
        rentalToDelete={rentalToDelete}
        deletingRental={deletingRental}
        deleteConfirmationOpen={deleteConfirmationOpen}
        selectedRentalActions={selectedRentalActions}
        editingRentalActions={editingRentalActions}
        formTitle={editing?.id ? "Modifier la location" : "Nouvelle location"}
        detailTitle="Détail de la location"
        submitLabel={editing?.id ? "Enregistrer" : "Envoyer la demande"}
        onCloseForm={closeForm}
        onCloseDetail={closeDetail}
        onSubmit={handleSubmit}
        onCreateSubMember={handleCreateSubMember}
        onEdit={openEdit}
        onDelete={handleDelete}
        onStatusChange={handleStatusChange}
        onTogglePayment={handleTogglePayment}
        onConfirmDelete={() => {
          void confirmDelete();
        }}
        onCancelDelete={cancelDelete}
      />
    </div>
  );
};
