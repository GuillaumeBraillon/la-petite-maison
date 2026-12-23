// ============================================================
// apiMappers.ts — Conversions DB (snake_case) ↔ App (camelCase)
// C'est LE SEUL endroit autorisé pour ces conversions.
// ============================================================

import type {
  Member,
  MemberAccessRecord,
  MemberAuthLink,
  MemberContact,
  PendingMemberInput,
  Rental,
  FinancialCategory,
  FinancialCategoryCode,
  FinancialTransaction,
  OwnerContributionSchedule,
  MemberRole,
  RentalStatus,
  FinancialTransactionType,
  FinancialTransactionSource,
  RentalFinancialComponent,
  ContributionFrequency,
  PushSubscriptionRecord,
  UserNotification,
  PublicPageContent,
  PublicPageImage,
  SuggestionCategory,
  SuggestionMessage,
  SuggestionVote,
} from "../types";
import type {
  DbMember,
  DbMemberAccess,
  DbMemberContact,
  DbRental,
  DbFinancialCategory,
  DbFinancialTransaction,
  DbOwnerContributionSchedule,
  DbPushSubscription,
  DbUserNotification,
  DbPublicPage,
  DbPublicPageImage,
  DbFeedbackMessage,
  DbFeedbackVote,
} from "./dbTypes";
import { toSafeInternalUrl } from "../utils/safeUrl";
import { fromCents, toCents } from "./financialCalculations";

const normalizeOptionalTextToNull = (value: string | undefined): string | null => {
  if (value === undefined) return null;
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
};

// ------------------------------------------------------------
// Member mappers
// ------------------------------------------------------------

export const mapMemberFromDb = (db: DbMember): Member => ({
  id: db.id,
  isAllowed: db.is_allowed,
  label: db.label,
  firstName: db.first_name,
  lastName: db.last_name,
  role: db.role as MemberRole,
  email: db.email ?? undefined,
  authProvider: db.auth_provider ?? undefined,
  avatarUrl: db.avatar_url ?? undefined,
  lastLogin: db.last_login ?? undefined,
  lastInactiveReminderAt: db.last_inactive_reminder_at ?? undefined,
  address: db.address ?? undefined,
  ownerId: db.owner_id ?? undefined,
  isEditor: db.is_editor ?? false,
  emailNotificationsEnabled: db.email_notifications_enabled ?? true,
  createdAt: db.created_at,
  updatedAt: db.updated_at,
});

export const mapMemberToDb = (member: Partial<Omit<Member, "id" | "createdAt" | "updatedAt">>): Partial<Omit<DbMember, "id" | "created_at" | "updated_at">> => {
  const mapped: Partial<Omit<DbMember, "id" | "created_at" | "updated_at">> = {
    ...(member.isAllowed !== undefined && { is_allowed: member.isAllowed }),
    ...(member.label !== undefined && { label: member.label }),
    ...(member.firstName !== undefined && { first_name: member.firstName }),
    ...(member.lastName !== undefined && { last_name: member.lastName }),
    ...(member.role !== undefined && { role: member.role }),
    // 'email' in member distingue "champ absent d'un update partiel" (pas inclus)
    // de "champ undefined dans un create" → on envoie null pour insérer NULL en DB
    ...("email" in member && {
      // Toujours en minuscules : send-email compare les adresses à l'identique (AUDIT I9).
      email: normalizeOptionalTextToNull(member.email)?.toLowerCase() ?? null,
    }),
    ...("authProvider" in member && {
      auth_provider: normalizeOptionalTextToNull(member.authProvider),
    }),
    ...(member.avatarUrl !== undefined && {
      avatar_url: normalizeOptionalTextToNull(member.avatarUrl),
    }),
    ...(member.lastLogin !== undefined && {
      last_login: member.lastLogin ?? null,
    }),
    ...(member.address !== undefined && {
      address: normalizeOptionalTextToNull(member.address),
    }),
    ...("ownerId" in member && { owner_id: member.ownerId ?? null }),
  };

  if (member.emailNotificationsEnabled !== undefined) {
    mapped.email_notifications_enabled = member.emailNotificationsEnabled;
  }

  // isEditor n'existe que pour role = "owner"
  // Si le rôle est fourni et n'est pas "owner", forcer is_editor à false en DB
  if (member.role !== undefined && member.role !== "owner") {
    mapped.is_editor = false;
  } else if (member.isEditor !== undefined) {
    mapped.is_editor = member.isEditor;
  }

  return mapped;
};

type DbMemberAuthLink = Partial<Pick<DbMember, "auth_user_id" | "email" | "auth_provider" | "avatar_url" | "last_login">>;

/** Champs de liaison compte ↔ membre : seuls les champs fournis sont écrits. */
export const mapMemberAuthLinkToDb = (link: MemberAuthLink): DbMemberAuthLink => ({
  ...(link.authUserId !== undefined && { auth_user_id: link.authUserId }),
  ...(link.email !== undefined && { email: link.email }),
  ...(link.authProvider !== undefined && { auth_provider: link.authProvider }),
  ...(link.avatarUrl !== undefined && { avatar_url: link.avatarUrl }),
  ...(link.lastLogin !== undefined && { last_login: link.lastLogin }),
});

export const mapMemberAccessFromDb = (db: DbMemberAccess): MemberAccessRecord => ({
  id: db.id,
  email: db.email ?? undefined,
  role: db.role as MemberRole,
  isAllowed: db.is_allowed,
  authProvider: db.auth_provider ?? undefined,
  avatarUrl: db.avatar_url ?? undefined,
  authUserId: db.auth_user_id ?? undefined,
});

/** Demande d'accès créée à la première connexion : toujours non autorisée. */
export const mapPendingMemberToDb = (member: PendingMemberInput): DbMemberAuthLink & Pick<DbMember, "is_allowed" | "label" | "first_name" | "last_name"> => ({
  ...mapMemberAuthLinkToDb(member),
  is_allowed: false,
  label: member.label,
  first_name: member.firstName,
  last_name: member.lastName,
});

export const mapMemberContactFromDb = (db: DbMemberContact): MemberContact => ({
  id: db.id,
  email: db.email ?? undefined,
  firstName: db.first_name ?? "",
  lastName: db.last_name ?? "",
  label: db.label ?? "",
  role: db.role as MemberRole,
  isEditor: db.is_editor ?? false,
});

// ------------------------------------------------------------
// Rental mappers
// ------------------------------------------------------------

export const mapRentalFromDb = (db: DbRental): Rental => ({
  id: db.id,
  startDate: db.start_date,
  endDate: db.end_date,
  ownerId: db.owner_id,
  subMemberId: db.sub_member_id ?? undefined,
  guestCount: db.guest_count,
  price: db.price,
  status: db.status as RentalStatus,
  notes: db.notes ?? undefined,
  electricityCost: db.electricity_cost ?? undefined,
  totalPrice: db.total_price ?? undefined,
  actualStartDate: db.actual_start_date ?? undefined,
  actualEndDate: db.actual_end_date ?? undefined,
  isPaid: db.is_paid,
  createdAt: db.created_at,
  updatedAt: db.updated_at,
});

export const mapRentalToDb = (
  rental: Partial<Omit<Rental, "id" | "createdAt" | "updatedAt">>
): Partial<Omit<DbRental, "id" | "created_at" | "updated_at">> => ({
  ...(rental.startDate !== undefined && { start_date: rental.startDate }),
  ...(rental.endDate !== undefined && { end_date: rental.endDate }),
  ...(rental.ownerId !== undefined && { owner_id: rental.ownerId }),
  // ROADMAP DATA-04 : la clé présente mais vide signifie « vider le champ » → null.
  // Une clé absente (mise à jour partielle) ne touche pas la colonne.
  ...("subMemberId" in rental && {
    sub_member_id: rental.subMemberId ?? null,
  }),
  ...(rental.guestCount !== undefined && { guest_count: rental.guestCount }),
  ...(rental.price !== undefined && { price: rental.price }),
  ...(rental.status !== undefined && { status: rental.status }),
  ...("notes" in rental && { notes: rental.notes ?? null }),
  ...("electricityCost" in rental && {
    // Arrondi au centime : la base refuse plus de 2 décimales (ROADMAP FIN-06).
    electricity_cost: rental.electricityCost == null ? null : fromCents(toCents(rental.electricityCost)),
  }),
  ...("totalPrice" in rental && {
    total_price: rental.totalPrice ?? null,
  }),
  ...("actualStartDate" in rental && {
    actual_start_date: rental.actualStartDate ?? null,
  }),
  ...("actualEndDate" in rental && {
    actual_end_date: rental.actualEndDate ?? null,
  }),
  ...(rental.isPaid !== undefined && { is_paid: rental.isPaid }),
});

// ------------------------------------------------------------
// Financial mappers
// ------------------------------------------------------------

export const mapFinancialCategoryFromDb = (db: DbFinancialCategory): FinancialCategory => ({
  id: db.id,
  type: db.transaction_type as FinancialTransactionType,
  name: db.name,
  code: (db.code ?? undefined) as FinancialCategoryCode | undefined,
  isSystem: db.is_system,
  isActive: db.is_active,
  createdByMemberId: db.created_by_member_id ?? undefined,
  createdAt: db.created_at,
  updatedAt: db.updated_at,
});

export const mapFinancialCategoryToDb = (
  category: Pick<FinancialCategory, "type" | "name"> & Partial<Pick<FinancialCategory, "createdByMemberId">>
): Pick<DbFinancialCategory, "transaction_type" | "name" | "created_by_member_id"> => ({
  transaction_type: category.type,
  name: category.name,
  created_by_member_id: category.createdByMemberId ?? null,
});

export const mapFinancialTransactionFromDb = (db: DbFinancialTransaction): FinancialTransaction => ({
  id: db.id,
  type: db.transaction_type as FinancialTransactionType,
  amount: db.amount,
  transactionDate: db.transaction_date,
  categoryId: db.category_id,
  description: db.description,
  source: db.source as FinancialTransactionSource,
  ownerId: db.owner_id ?? undefined,
  rentalId: db.rental_id ?? undefined,
  rentalComponent: (db.rental_component ?? undefined) as RentalFinancialComponent | undefined,
  contributionScheduleId: db.contribution_schedule_id ?? undefined,
  contributionDueDate: db.contribution_due_date ?? undefined,
  recordedByMemberId: db.recorded_by_member_id ?? undefined,
  voidedAt: db.voided_at ?? undefined,
  createdAt: db.created_at,
  updatedAt: db.updated_at,
});

export const mapFinancialTransactionToDb = (
  transaction: Partial<Omit<FinancialTransaction, "id" | "createdAt" | "updatedAt">>
): Partial<Omit<DbFinancialTransaction, "id" | "created_at" | "updated_at">> => ({
  ...(transaction.type !== undefined && { transaction_type: transaction.type }),
  ...(transaction.amount !== undefined && { amount: transaction.amount }),
  ...("transactionDate" in transaction && { transaction_date: transaction.transactionDate ?? null }),
  ...(transaction.categoryId !== undefined && { category_id: transaction.categoryId }),
  ...(transaction.description !== undefined && { description: transaction.description }),
  ...(transaction.source !== undefined && { source: transaction.source }),
  ...("ownerId" in transaction && { owner_id: transaction.ownerId ?? null }),
  ...("rentalId" in transaction && { rental_id: transaction.rentalId ?? null }),
  ...("rentalComponent" in transaction && { rental_component: transaction.rentalComponent ?? null }),
  ...("contributionScheduleId" in transaction && { contribution_schedule_id: transaction.contributionScheduleId ?? null }),
  ...("contributionDueDate" in transaction && { contribution_due_date: transaction.contributionDueDate ?? null }),
  ...("recordedByMemberId" in transaction && { recorded_by_member_id: transaction.recordedByMemberId ?? null }),
  ...("voidedAt" in transaction && { voided_at: transaction.voidedAt ?? null }),
});

export const mapOwnerContributionScheduleFromDb = (db: DbOwnerContributionSchedule): OwnerContributionSchedule => ({
  id: db.id,
  ownerId: db.owner_id,
  amount: db.amount,
  frequency: db.frequency as ContributionFrequency,
  startDate: db.start_date,
  endDate: db.end_date,
  paymentDay: db.payment_day,
  isActive: db.is_active,
  deactivatedAt: db.deactivated_at ?? undefined,
  createdByMemberId: db.created_by_member_id ?? undefined,
  createdAt: db.created_at,
  updatedAt: db.updated_at,
});

export const mapOwnerContributionScheduleToDb = (
  schedule: Partial<Omit<OwnerContributionSchedule, "id" | "createdAt" | "updatedAt">>
): Partial<Omit<DbOwnerContributionSchedule, "id" | "created_at" | "updated_at">> => ({
  ...(schedule.ownerId !== undefined && { owner_id: schedule.ownerId }),
  ...(schedule.amount !== undefined && { amount: schedule.amount }),
  ...(schedule.frequency !== undefined && { frequency: schedule.frequency }),
  ...(schedule.startDate !== undefined && { start_date: schedule.startDate }),
  ...(schedule.endDate !== undefined && { end_date: schedule.endDate }),
  ...(schedule.paymentDay !== undefined && { payment_day: schedule.paymentDay }),
  ...(schedule.isActive !== undefined && { is_active: schedule.isActive }),
  ...("deactivatedAt" in schedule && { deactivated_at: schedule.deactivatedAt ?? null }),
  ...("createdByMemberId" in schedule && { created_by_member_id: schedule.createdByMemberId ?? null }),
});

// ------------------------------------------------------------
// Push subscription mappers
// ------------------------------------------------------------

export const mapPushSubscriptionFromDb = (db: DbPushSubscription): PushSubscriptionRecord => ({
  id: db.id,
  userId: db.user_id,
  endpoint: db.endpoint,
  p256dh: db.p256dh,
  auth: db.auth,
  createdAt: db.created_at,
});

export const mapPushSubscriptionToDb = (
  subscription: Pick<PushSubscriptionRecord, "userId" | "endpoint" | "p256dh" | "auth">
): Pick<DbPushSubscription, "user_id" | "endpoint" | "p256dh" | "auth"> => ({
  user_id: subscription.userId,
  endpoint: subscription.endpoint,
  p256dh: subscription.p256dh,
  auth: subscription.auth,
});

export const mapUserNotificationFromDb = (db: DbUserNotification): UserNotification => ({
  id: db.id,
  userId: db.user_id,
  type: db.type as UserNotification["type"],
  title: db.title,
  body: db.body,
  url: toSafeInternalUrl(db.url),
  isRead: db.is_read,
  createdAt: db.created_at,
});

// ------------------------------------------------------------
// PublicPage mappers
// ------------------------------------------------------------

export const mapPublicPageFromDb = (db: DbPublicPage): PublicPageContent => ({
  title: db.title,
  subtitle: db.subtitle ?? undefined,
  description: db.description ?? undefined,
  practicalInfo: db.practical_info ?? undefined,
  updatedAt: db.updated_at,
});

export const mapPublicPageToDb = (
  updates: Partial<Pick<PublicPageContent, "title" | "subtitle" | "description" | "practicalInfo">>
): Partial<Pick<DbPublicPage, "title" | "subtitle" | "description" | "practical_info">> => ({
  ...(updates.title !== undefined && { title: updates.title }),
  ...("subtitle" in updates && { subtitle: updates.subtitle ?? null }),
  ...("description" in updates && { description: updates.description ?? null }),
  ...("practicalInfo" in updates && { practical_info: updates.practicalInfo ?? null }),
});

/** `resolvePublicUrl` transforme le chemin de stockage en URL publique. */
export const mapPublicPageImageFromDb = (db: DbPublicPageImage, resolvePublicUrl: (storagePath: string) => string): PublicPageImage => ({
  id: db.id,
  storagePath: db.storage_path,
  publicUrl: resolvePublicUrl(db.storage_path),
  caption: db.caption ?? undefined,
  position: db.position,
  createdAt: db.created_at,
});

export const mapPublicPageImageToDb = (
  image: Pick<PublicPageImage, "storagePath" | "position"> & Partial<Pick<PublicPageImage, "caption">>
): Pick<DbPublicPageImage, "storage_path" | "caption" | "position"> => ({
  storage_path: image.storagePath,
  caption: image.caption ?? null,
  position: image.position,
});

// ------------------------------------------------------------
// Suggestion mappers
// ------------------------------------------------------------

export const mapSuggestionMessageFromDb = (db: DbFeedbackMessage): SuggestionMessage => ({
  id: db.id,
  authorId: db.author_id ?? undefined,
  category: db.category as SuggestionCategory,
  body: db.body,
  parentId: db.parent_id ?? undefined,
  createdAt: db.created_at,
  updatedAt: db.updated_at,
});

export const mapSuggestionMessageToDb = (
  message: Partial<Omit<SuggestionMessage, "id" | "createdAt" | "updatedAt">>
): Partial<Omit<DbFeedbackMessage, "id" | "author_id" | "created_at" | "updated_at">> & { author_id?: string } => ({
  ...(message.authorId !== undefined && { author_id: message.authorId }),
  ...(message.category !== undefined && { category: message.category }),
  ...(message.body !== undefined && { body: message.body }),
  ...("parentId" in message && { parent_id: message.parentId ?? null }),
});

export const mapSuggestionVoteFromDb = (db: DbFeedbackVote): SuggestionVote => ({
  id: db.id,
  messageId: db.message_id,
  memberId: db.member_id,
  value: db.value as 1 | -1,
  createdAt: db.created_at,
});
