// ============================================================
// types.ts — Source de vérité des types métier de l'application
// Les props des composants sont dans componentProps.ts (ROADMAP FE-06).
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
  /** Année(s) de budget, si elle diffère de la date de paiement (ROADMAP FIN-07). */
  budgetNote?: string;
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
// Affichage (calendrier, liste des locations)
// ------------------------------------------------------------

export interface CalendarEvent {
  type: "holiday" | "vacation";
  label: string;
}

/** Affichage de la liste des locations (ROADMAP UX-02). */
export type RentalViewMode = "cards" | "table";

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
