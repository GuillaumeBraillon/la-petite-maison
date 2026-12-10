import type { ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import type { ParsedChangelog } from "./services/changelogParser";

// ============================================================
// types.ts — Source de vérité unique pour toutes les interfaces
// ============================================================

export type MemberRole = "admin" | "owner" | "sub_member";
export type RentalStatus = "pending" | "confirmed" | "rejected" | "completed";
export type RentalStatusFilter = "all" | RentalStatus;
export type RentalPaymentFilter = "all" | "paid" | "unpaid";
export type NotificationType =
  | "rental_created"
  | "rental_confirmed"
  | "rental_rejected"
  | "rental_completed"
  | "rental_deleted"
  | "rental_paid"
  | "request_pending"
  | "app_updated"
  | "suggestion_posted";

export type SuggestionCategory = "equipment" | "rentals" | "local" | "rules" | "other";
// ------------------------------------------------------------
// Member
// ------------------------------------------------------------

export interface Member {
  id: string;
  /** Autorisation d'accès à l'application (whitelist) */
  isAllowed: boolean;
  /** Libellé éditable, ex: "Copine de Nicole" */
  label: string;
  firstName: string;
  lastName: string;
  role: MemberRole;
  /** Email — optionnel */
  email?: string;
  /** Provider d'authentification Supabase (`google`, `email`, ...) */
  authProvider?: string;
  /** Avatar profil (Google) — optionnel */
  avatarUrl?: string;
  /** Date ISO de la dernière connexion — optionnel */
  lastLogin?: string;
  /** Date ISO de la dernière relance d'inactivité envoyée — optionnel */
  lastInactiveReminderAt?: string;
  /** Adresse postale — optionnelle */
  address?: string;
  /** Lien vers le propriétaire parent (pour sub_member) */
  ownerId?: string;
  /** Pour role="owner" : true = peut valider locations&membres, false = lecture seule */
  isEditor: boolean;
  /** Préférence : true = recevoir les notifications par email */
  emailNotificationsEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

// ------------------------------------------------------------
// Rental
// ------------------------------------------------------------

export interface Rental {
  id: string;
  /** ISO date — par défaut dimanche midi */
  startDate: string;
  /** ISO date — par défaut dimanche midi suivant */
  endDate: string;
  /** Propriétaire principal */
  ownerId: string;
  /** Enfant / membre */
  subMemberId?: string;
  /** Nombre de personnes */
  guestCount: number;
  /** Tarif libre */
  price: number;
  status: RentalStatus;
  /** Commentaires post-location */
  notes?: string;
  /** Coût électricité (€) */
  electricityCost?: number;
  /** Total final (tarif location + coût électrique) — modifiable en clôture */
  totalPrice?: number;
  /** Date de début réelle (si différente de la date prévue — départ anticipé, arrivée tardive…) */
  actualStartDate?: string;
  /** Date de fin réelle (si différente de la date prévue) */
  actualEndDate?: string;
  /** Paiement confirmé par le validateur */
  isPaid: boolean;
  createdAt: string;
  updatedAt: string;
}

export type FinancialTransactionType = "income" | "expense";

/** Filtres de la liste des mouvements (page Finances). */
export interface FinancialTransactionFilters {
  type: "all" | FinancialTransactionType;
  categoryId: "all" | string;
  ownerId: "all" | string;
}

/** Paiement d'une location dans la liste des mouvements : part location et électricité regroupées. */
export interface RentalPaymentGroupView {
  kind: "rental";
  key: string;
  rentalId: string;
  date: string;
  details: string;
  components: { id: string; label: string; amount: number }[];
  totalCents: number;
  /** Note de la location, affichée quand rien n'a été encaissé pour la part location. */
  zeroAmountNote?: string;
  hasPriceAdjustment: boolean;
  /** « Retiré le … » pour un mouvement annulé. */
  voidedLabel?: string;
}

/** Mouvement seul dans la liste des mouvements. */
export interface FinancialTransactionView {
  kind: "single";
  key: string;
  transaction: FinancialTransaction;
  date: string;
  isIncome: boolean;
  categoryName: string;
  description: string;
  ownerLabel?: string;
  zeroAmountNote?: string;
  voidedLabel?: string;
  /** Seuls les mouvements saisis à la main et non retirés se modifient. */
  isEditable: boolean;
}

export type FinancialTransactionListItemView = RentalPaymentGroupView | FinancialTransactionView;

/** Échéance d'un échéancier dont on enregistre la réception. */
export interface ContributionReceiptDraft {
  scheduleId: string;
  dueDate: string;
  amount: number;
  ownerId: string;
}
export type FinancialTransactionSource = "manual" | "rental";
export type RentalFinancialComponent = "rent" | "electricity";
export type ContributionFrequency = "monthly" | "quarterly" | "annual";

/** Liaison entre un compte de connexion et une fiche membre (champs absents de `Member`). */
export interface MemberAuthLink {
  authUserId?: string;
  email?: string;
  authProvider?: string;
  avatarUrl?: string;
  lastLogin?: string;
}

/** Fiche membre lue à la connexion pour vérifier l'accès. */
export interface MemberAccessRecord extends Omit<MemberAuthLink, "lastLogin"> {
  id: string;
  role: MemberRole;
  isAllowed: boolean;
}

/** Nouvelle demande d'accès créée à la première connexion. */
export interface PendingMemberInput extends Omit<MemberAuthLink, "lastLogin"> {
  label: string;
  firstName: string;
  lastName: string;
}

/** Coordonnées d'un membre utilisées par les notifications. */
export interface MemberContact {
  id: string;
  email?: string;
  firstName: string;
  lastName: string;
  label: string;
  role: MemberRole;
  isEditor: boolean;
}

/** Code fixe des catégories dont le code dépend (ROADMAP FIN-01) : leur nom peut changer, pas leur code. */
export type FinancialCategoryCode = "rentals" | "owner_contributions";

export interface FinancialCategory {
  id: string;
  type: FinancialTransactionType;
  name: string;
  /** Présent seulement pour « Locations » et « Versements des propriétaires ». */
  code?: FinancialCategoryCode;
  isSystem: boolean;
  isActive: boolean;
  createdByMemberId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialTransaction {
  id: string;
  type: FinancialTransactionType;
  amount: number;
  transactionDate: string | null;
  categoryId: string;
  description: string;
  source: FinancialTransactionSource;
  ownerId?: string;
  rentalId?: string;
  rentalComponent?: RentalFinancialComponent;
  contributionScheduleId?: string;
  contributionDueDate?: string;
  recordedByMemberId?: string;
  voidedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialTransactionInput {
  type: FinancialTransactionType;
  amount: number;
  transactionDate: string;
  categoryId: string;
  description: string;
  ownerId?: string;
  contributionScheduleId?: string;
  contributionDueDate?: string;
  recordedByMemberId: string;
}

export interface OwnerContributionSchedule {
  id: string;
  ownerId: string;
  amount: number;
  frequency: ContributionFrequency;
  startDate: string;
  endDate: string;
  paymentDay: number;
  isActive: boolean;
  deactivatedAt?: string;
  createdByMemberId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OwnerContributionScheduleInput {
  ownerId: string;
  amount: number;
  frequency: ContributionFrequency;
  startDate: string;
  endDate: string;
  paymentDay: number;
  createdByMemberId: string;
}

export interface ExpectedContribution {
  scheduleId: string;
  ownerId: string;
  dueDate: string;
  amount: number;
  receivedTransaction?: FinancialTransaction;
}

// ------------------------------------------------------------

export interface PushSubscriptionRecord {
  id: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  createdAt: string;
}

export interface UserNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  url?: string;
  isRead: boolean;
  createdAt: string;
}

// ------------------------------------------------------------
// Errors
// ------------------------------------------------------------

export interface AppError {
  message: string;
  code?: string;
  status?: number;
  context?: string;
  details?: string;
  hint?: string;
  operationId?: string;
  timestamp?: string;
  page?: string;
}

// ------------------------------------------------------------
// Page props partagées
// ------------------------------------------------------------

export interface BasePageProps {
  currentMember?: Member;
  onRefresh: () => Promise<void>;
}

export interface MembersPageSharedProps extends BasePageProps {
  members: Member[];
}

export interface RentalsMembersPageSharedProps extends BasePageProps {
  rentals: Rental[];
  members: Member[];
}

export interface DashboardPageProps extends RentalsMembersPageSharedProps {
  onOpenRentalsWithStatus?: (status: RentalStatus, ownerId?: string) => void;
  onOpenRentalsWithPayment?: (payment: RentalPaymentFilter) => void;
  onOpenSuggestions?: () => void;
}

export interface RentalsPageProps extends RentalsMembersPageSharedProps {
  initialStatusFilter?: RentalStatusFilter;
  initialOwnerFilter?: string | "all";
  initialPaymentFilter?: RentalPaymentFilter;
  initialRentalIdToOpen?: string | null;
  onInitialRentalOpenHandled?: (rentalId: string) => void;
}

// ------------------------------------------------------------
// Form values partagées
// ------------------------------------------------------------

export type MemberFormValues = Omit<Member, "id" | "createdAt" | "updatedAt">;
export type RentalFormValues = Omit<Rental, "id" | "createdAt" | "updatedAt">;

export interface CreateSubMemberInput {
  firstName: string;
  lastName: string;
  label: string;
  role: "sub_member";
  ownerId?: string;
}

// ------------------------------------------------------------
// Component props partagées
// ------------------------------------------------------------

export interface CalendarEvent {
  type: "holiday" | "vacation";
  label: string;
}

export interface CalendarViewProps {
  rentals: Rental[];
  members: Member[];
  onRentalClick?: (rental: Rental) => void;
  onCreateClick?: () => void;
  onDayClick?: (date: Date) => void;
}

export interface CalendarCellProps {
  date: Date;
  rentals: Rental[];
  memberIndex: Map<string, Member>;
  isToday: boolean;
  isCurrentMonth: boolean;
  events?: CalendarEvent[];
  onRentalClick?: (rental: Rental) => void;
  onDayClick?: (date: Date) => void;
}

export interface RentalBadgeProps {
  rental: Rental;
  owner?: Member;
  labelOverride?: string;
  cellDate?: Date;
  onClick?: (rental: Rental) => void;
}

export type AvatarSize = "xs" | "sm" | "md";
export type AvatarInitialSource = "firstName" | "lastName" | "all";

export interface AvatarProps {
  member?: Pick<Member, "firstName" | "lastName" | "avatarUrl">;
  owner?: Pick<Member, "firstName" | "lastName" | "avatarUrl">;
  subMember?: Pick<Member, "firstName" | "lastName" | "avatarUrl">;
  alt?: string;
  size?: AvatarSize;
  fallbackInitialSource?: AvatarInitialSource;
  className?: string;
  showFallback?: boolean;
}

export interface DashboardStatsProps {
  rentals: Rental[];
  members: Member[];
  currentMember?: Member;
  onStatusCardClick?: (status: RentalStatus, ownerId?: string) => void;
  onPaymentCardClick?: (payment: RentalPaymentFilter) => void;
}

export interface MemberFormProps {
  initialValues?: Partial<MemberFormValues>;
  members?: Member[];
  canEdit?: boolean;
  canToggleAuth?: boolean;
  /** Rôle et statut « Validateur » modifiables (admin uniquement, décision D6). */
  canChangeRole?: boolean;
  onSubmit: (values: MemberFormValues) => Promise<void>;
  onAuthorize?: (email: string, values: MemberFormValues) => Promise<void>;
  onToggleAuthorization?: (isAllowed: boolean, values: MemberFormValues) => Promise<void>;
  onCancel: () => void;
  submitLabel?: string;
}

export interface MemberCardProps {
  member: Member;
  ownerName?: string;
  canEdit?: boolean;
  canDelete?: boolean;
  canSendPasswordReset?: boolean;
  onSendPasswordReset?: (member: Member) => void;
  sendingPasswordReset?: boolean;
  onEdit: (member: Member) => void;
  onDelete: (member: Member) => void;
}

export interface MemberListProps {
  members: Member[];
  canEdit?: boolean;
  canDelete?: boolean;
  canSendPasswordReset?: boolean;
  onSendPasswordReset?: (member: Member) => void;
  sendingPasswordResetForId?: string | null;
  onEdit: (member: Member) => void;
  onDelete: (member: Member) => void;
}

export interface RentalFormProps {
  initialValues?: Partial<RentalFormValues>;
  /** Id de la location modifiée (absent en création) */
  rentalId?: string;
  members: Member[];
  /** Toutes les locations, pour signaler les chevauchements de dates */
  rentals?: Rental[];
  canEdit?: boolean;
  isEditing?: boolean;
  currentMember?: Member;
  onSubmit: (values: RentalFormValues) => Promise<void>;
  onCancel: () => void;
  submitLabel?: string;
  onCreateSubMember?: (data: CreateSubMemberInput) => Promise<Member>;
}

export interface RentalCardProps {
  rental: Rental;
  owner?: Member;
  subMember?: Member;
  canEdit?: boolean;
  canDelete?: boolean;
  canTogglePayment?: boolean;
  onClick?: (rental: Rental) => void;
  onEdit?: (rental: Rental) => void;
  onDelete?: (rental: Rental) => void;
  onTogglePayment?: (rental: Rental) => void;
}

/** Affichage de la liste des locations (ROADMAP UX-02). */
export type RentalViewMode = "cards" | "table";

export interface RentalListProps {
  rentals: Rental[];
  members: Member[];
  currentMember?: Member | null;
  /** Cartes (par défaut) ou tableau compact. */
  viewMode?: RentalViewMode;
  onClick?: (rental: Rental) => void;
  onEdit?: (rental: Rental) => void;
  onDelete?: (rental: Rental) => void;
  onTogglePayment?: (rental: Rental) => void;
}

export interface RentalTableRowProps {
  rental: Rental;
  owner?: Member;
  subMember?: Member;
  canEdit: boolean;
  canDelete: boolean;
  canTogglePayment: boolean;
  onClick?: (rental: Rental) => void;
  onEdit?: (rental: Rental) => void;
  onDelete?: (rental: Rental) => void;
  onTogglePayment?: (rental: Rental) => void;
}

export interface RentalDetailProps {
  rental: Rental;
  owner?: Member;
  subMember?: Member;
  canEdit?: boolean;
  canDelete?: boolean;
  canEditStatus?: boolean;
  canTogglePayment?: boolean;
  onEdit: (rental: Rental) => void;
  onDelete: (rental: Rental) => void;
  onStatusChange: (rentalId: string, newStatus: RentalStatus) => Promise<void>;
  onTogglePayment?: (rental: Rental) => void;
}

export interface DetailRowProps {
  icon: ReactNode;
  label: string;
  value: string;
}

export interface KpiCardProps {
  label: string;
  value: string | number;
  icon: ReactNode;
  trend?: string;
  trendUp?: boolean;
  className?: string;
  compact?: boolean;
}

export interface LoginViewProps {
  onLoginGoogle: () => void;
  onLoginEmail: (email: string, password: string) => void;
  onSignUp: (email: string, password: string) => void;
  onResetPassword: (email: string) => void;
  loadingGoogle: boolean;
  loadingEmail: boolean;
  loadingSignUp: boolean;
  loadingReset: boolean;
  error?: string | null;
  info?: string | null;
}

export interface ResetPasswordViewProps {
  onSubmit: (password: string) => void;
  onContinue: () => void;
  loading: boolean;
  error?: string | null;
  success?: string | null;
}

export interface UnauthorizedViewProps {
  userEmail?: string;
  onLogout: () => void;
}

export interface ErrorDisplayProps {
  error: AppError;
  onDismiss?: () => void;
  className?: string;
}

export type FilterOption = { value: string; label: string };

export interface SelectControl {
  id: string;
  label: string;
  type: "select";
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
}

export interface FilterBarProps {
  controls: SelectControl[];
  onReset?: () => void;
  label?: string;
}

export type BadgeVariant = "default" | "primary" | "success" | "warning" | "danger" | "info";

export interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}

export interface NotificationToggleProps {
  className?: string;
  compact?: boolean;
  /** Contexte d'affichage :
   * - `"subscribed"` → visible uniquement quand souscrit (pour se désabonner)
   * - `"unsubscribed"` → visible uniquement quand non souscrit (pour s'abonner)
   */
  showWhen?: "subscribed" | "unsubscribed";
}

export type ModalSize = "sm" | "md" | "lg";

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: ModalSize;
}

export interface ComboboxOption {
  id: string;
  label: string;
  sublabel?: string;
}

export interface ComboboxProps {
  label?: string;
  value: string;
  options: ComboboxOption[];
  onChange: (id: string) => void;
  onCreate?: (searchText: string) => void;
  placeholder?: string;
  disabled?: boolean;
  error?: string;
}

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}

export interface UserMenuProps {
  userEmail?: string;
  currentMember?: Member | null;
  onLogout: () => void;
  session: Session | null;
  appVersion?: string;
  className?: string;
  compact?: boolean;
  onMemberEmailToggled?: (newValue: boolean) => void;
}

export interface ErrorModalProps {
  error: AppError;
  onClose: () => void;
}

export interface WhatsNewModalProps {
  entries: ParsedChangelog[];
  onDismiss: () => void;
}

export interface UserInfoCardProps {
  currentMember?: Member | null;
  session: Session | null;
  onLogout: () => void;
  appVersion?: string;
  onMemberEmailToggled?: (newValue: boolean) => void;
}

export interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
}

export interface ErrorProviderProps {
  children: ReactNode;
}

export interface ToastProviderProps {
  children: ReactNode;
}

export interface AppShellProps {
  session: Session;
}

// ------------------------------------------------------------
// Page publique
// ------------------------------------------------------------

export interface PublicPageContent {
  title: string;
  subtitle?: string;
  description?: string;
  practicalInfo?: string;
  updatedAt: string;
}

export interface PublicPageImage {
  id: string;
  storagePath: string;
  publicUrl: string;
  caption?: string;
  position: number;
  createdAt: string;
}

export type PublicPageData = {
  content: PublicPageContent;
  images: PublicPageImage[];
};

export interface PublicPageViewProps {
  content: PublicPageContent;
  images: PublicPageImage[];
  canEdit: boolean;
  hasSession: boolean;
  onEditClick: () => void;
}

export interface PublicPageEditorProps {
  content: PublicPageContent;
  images: PublicPageImage[];
  saving: boolean;
  onSave: (updates: Partial<Pick<PublicPageContent, "title" | "subtitle" | "description" | "practicalInfo">>) => Promise<void>;
  onAddImage: (file: File) => Promise<void>;
  onDeleteImage: (image: PublicPageImage) => Promise<void>;
  onCancel: () => void;
}

export interface PublicPageImageGridProps {
  images: PublicPageImage[];
  editMode?: boolean;
  uploading?: boolean;
  onAdd?: (file: File) => Promise<void>;
  onDelete?: (image: PublicPageImage) => Promise<void>;
}

// ------------------------------------------------------------
// Suggestion (forum de suggestions)
// ------------------------------------------------------------

export interface SuggestionMessage {
  id: string;
  /** undefined si l'auteur a été supprimé (author_id NULL en DB) */
  authorId?: string;
  category: SuggestionCategory;
  body: string;
  /** undefined = message racine, sinon id du message parent (un seul niveau) */
  parentId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SuggestionVote {
  id: string;
  messageId: string;
  memberId: string;
  value: 1 | -1;
  createdAt: string;
}

export interface SuggestionsPageProps {
  currentMember?: Member;
  members: Member[];
}
