// ============================================================
// componentProps.ts — Props des composants et pages partagées (ROADMAP FE-06)
// Les types métier restent dans types.ts.
// ============================================================

import type { ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import type { ParsedChangelog } from "./services/changelogParser";
import type {
  RentalStatus,
  RentalStatusFilter,
  RentalPaymentFilter,
  Member,
  Rental,
  AppError,
  MemberFormValues,
  RentalFormValues,
  CreateSubMemberInput,
  CalendarEvent,
  RentalViewMode,
  PublicPageContent,
  PublicPageImage,
} from "./types";

export interface DashboardPageProps {
  onOpenRentalsWithStatus?: (status: RentalStatus, year: number, ownerId?: string) => void;
  onOpenRentalsWithPayment?: (payment: RentalPaymentFilter) => void;
  onOpenSuggestions?: () => void;
}

export interface RentalsPageProps {
  initialStatusFilter?: RentalStatusFilter;
  initialOwnerFilter?: string | "all";
  initialPaymentFilter?: RentalPaymentFilter;
  /** Année à afficher ; absente : l'année en cours, ou toutes si un autre filtre est demandé. */
  initialYearFilter?: number;
  initialRentalIdToOpen?: string | null;
  onInitialRentalOpenHandled?: (rentalId: string) => void;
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
  /** `year` : année sur laquelle porte le compteur cliqué. */
  onStatusCardClick?: (status: RentalStatus, year: number, ownerId?: string) => void;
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
  /** Crée le membre et l'autorise, en une fois. */
  onAuthorize?: (values: MemberFormValues) => Promise<void>;
  /** Autorise ou retire l'accès, et enregistre aussi tout le formulaire. */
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
  /** Renvoie `true` si le compte est créé ; sinon le formulaire reste affiché. */
  onSignUp: (email: string, password: string) => Promise<boolean>;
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

export interface ConnectionErrorViewProps {
  message: string;
  onRetry: () => void;
  onLogout: () => void;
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
