/**
 * rentalNotificationPlan.ts — Qui doit être prévenu d'un événement de location (ROADMAP NOTIF-01).
 *
 * Code pur, sans import : il tourne dans l'Edge Function `process-notification-outbox` (Deno)
 * et dans les tests Vitest de l'application. Il reproduit les règles de destinataires de
 * `src/services/rentalNotifications.ts` (push) et `src/services/emailNotifications.ts` (email),
 * qui restent la référence tant que l'envoi se fait depuis le navigateur.
 *
 * Étape 2 (mode « à blanc ») : le plan est enregistré et journalisé, rien n'est envoyé.
 * Le texte de chaque envoi est construit par `rentalNotificationContent.ts`.
 */

export type OutboxEventType = "rental_created" | "rental_status_changed" | "rental_completed" | "rental_payment_changed" | "rental_deleted";

export type PlanRentalStatus = "pending" | "confirmed" | "rejected" | "completed";

/**
 * Ligne `rentals` (snake_case) telle que l'enregistre le trigger. Le plan n'utilise que les
 * premiers champs ; les suivants servent au texte des messages (`rentalNotificationContent.ts`).
 */
export type OutboxRentalRow = {
  id: string;
  owner_id: string;
  sub_member_id: string | null;
  status: PlanRentalStatus;
  is_paid: boolean;
  start_date?: string;
  end_date?: string;
  actual_start_date?: string | null;
  actual_end_date?: string | null;
  guest_count?: number;
  price?: number;
  electricity_cost?: number | null;
  total_price?: number | null;
  notes?: string | null;
};

/** Champs de `members` utiles au plan. */
export type PlanMember = {
  id: string;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  label?: string | null;
  role: string;
  is_editor: boolean | null;
  is_allowed: boolean | null;
  auth_user_id: string | null;
};

export type OutboxEvent = {
  event_type: OutboxEventType;
  previous_status: PlanRentalStatus | null;
  rental: OutboxRentalRow;
  actor_auth_user_id: string | null;
};

export type NotificationChannel = "push" | "email";

/** Rôle du destinataire dans le message : il choisit le texte (personnel ou diffusion). */
export type RecipientAudience = "owner" | "sub_member" | "observer" | "validator";

export type PushNotificationType =
  | "rental_created"
  | "rental_confirmed"
  | "rental_rejected"
  | "request_pending"
  | "rental_completed"
  | "rental_deleted"
  | "rental_paid";

export type PlannedDelivery = {
  channel: NotificationChannel;
  audience: RecipientAudience;
  type: PushNotificationType;
  recipients: string[];
};

export type RentalNotificationPlan = {
  deliveries: PlannedDelivery[];
  ownerName: string;
  subMemberName: string | null;
  ownerEmail: string | null;
  /** Auteur de l'action (null : action sans session, par exemple en SQL). */
  actorName: string | null;
  actorEmail: string | null;
};

/** Même repli que `UNKNOWN_MEMBER_NAME` (`src/services/messageCatalog.ts`). */
export const UNKNOWN_MEMBER_NAME = "membre inconnu";

export const normalizePlanEmail = (email: string | null | undefined): string | null => {
  const normalized = email?.trim().toLowerCase();
  return normalized ? normalized : null;
};

const getFullName = (member: PlanMember | undefined): string => `${member?.first_name ?? ""} ${member?.last_name ?? ""}`.trim();

/** Nom de l'auteur, comme `getCurrentNotificationActor` : nom complet, sinon libellé, sinon début de l'email. */
const getActorName = (member: PlanMember): string | null =>
  getFullName(member) || member.label?.trim() || normalizePlanEmail(member.email)?.split("@")[0]?.trim() || null;

/** Audiences de diffusion, comme `getNotificationAudiences` : membres autorisés ayant un email. */
export const getPlanAudiences = (members: PlanMember[]): { ownerEmails: string[]; validatorEmails: string[] } => {
  const ownerEmails = new Set<string>();
  const validatorEmails = new Set<string>();
  for (const member of members) {
    if (!member.is_allowed) continue;
    const email = normalizePlanEmail(member.email);
    if (!email) continue;
    if (member.role === "owner") ownerEmails.add(email);
    if (member.role === "admin" || (member.role === "owner" && member.is_editor)) validatorEmails.add(email);
  }
  return { ownerEmails: [...ownerEmails], validatorEmails: [...validatorEmails] };
};

/** Même calcul que `getObserverRecipients` (`src/utils/notificationUtils.ts`). */
export const getPlanObserverRecipients = (
  ownerEmails: string[],
  validatorEmails: string[],
  excludedEmails: Set<string>
): { validatorRecipients: string[]; ownerObserverRecipients: string[] } => {
  const validatorRecipients = Array.from(new Set(validatorEmails.filter((email) => !excludedEmails.has(email))));
  const ownerObserverRecipients = Array.from(new Set(ownerEmails.filter((email) => !excludedEmails.has(email) && !validatorRecipients.includes(email))));
  return { validatorRecipients, ownerObserverRecipients };
};

const STATUS_PUSH_TYPES: Record<"pending" | "confirmed" | "rejected", PushNotificationType> = {
  pending: "request_pending",
  confirmed: "rental_confirmed",
  rejected: "rental_rejected",
};

const isBroadcastStatus = (status: PlanRentalStatus): status is "pending" | "confirmed" | "rejected" =>
  status === "pending" || status === "confirmed" || status === "rejected";

/** Type de notification d'un événement, ou null s'il ne notifie personne. */
export const getEventPushType = (event: OutboxEvent): PushNotificationType | null => {
  switch (event.event_type) {
    case "rental_created":
      return "rental_created";
    case "rental_completed":
      return "rental_completed";
    case "rental_deleted":
      return "rental_deleted";
    case "rental_payment_changed":
      return "rental_paid";
    case "rental_status_changed":
      if (event.previous_status === event.rental.status) return null;
      return isBroadcastStatus(event.rental.status) ? STATUS_PUSH_TYPES[event.rental.status] : null;
  }
};

/**
 * Plan d'envoi d'un événement : pour chaque canal, les destinataires de chaque audience.
 *
 * Règles reprises de l'application :
 * - le propriétaire puis le membre « Famille & Amis » (s'il est différent) reçoivent un message personnel ;
 * - les validateurs (admins + propriétaires validateurs) et les autres propriétaires reçoivent la diffusion,
 *   sans ceux déjà prévenus personnellement ;
 * - paiement : push seulement, aux propriétaires (pas aux admins), comme `notifyPaymentToggled` ;
 * - un paquet sans destinataire n'est pas planifié.
 */
export const planRentalNotifications = (event: OutboxEvent, members: PlanMember[]): RentalNotificationPlan => {
  const owner = members.find((member) => member.id === event.rental.owner_id);
  const subMember = event.rental.sub_member_id ? members.find((member) => member.id === event.rental.sub_member_id) : undefined;
  const actor = event.actor_auth_user_id ? members.find((member) => member.auth_user_id === event.actor_auth_user_id) : undefined;

  const plan: RentalNotificationPlan = {
    deliveries: [],
    ownerName: getFullName(owner) || UNKNOWN_MEMBER_NAME,
    subMemberName: getFullName(subMember) || null,
    ownerEmail: normalizePlanEmail(owner?.email),
    actorName: actor ? getActorName(actor) : null,
    actorEmail: normalizePlanEmail(actor?.email),
  };

  const type = getEventPushType(event);
  if (!type) return plan;

  const ownerEmail = plan.ownerEmail;
  const subMemberEmail = normalizePlanEmail(subMember?.email);
  const { ownerEmails, validatorEmails } = getPlanAudiences(members);
  const channels: NotificationChannel[] = event.event_type === "rental_payment_changed" ? ["push"] : ["push", "email"];

  const personal: { audience: RecipientAudience; email: string }[] = [];
  if (ownerEmail) personal.push({ audience: "owner", email: ownerEmail });
  if (subMemberEmail && subMemberEmail !== ownerEmail) personal.push({ audience: "sub_member", email: subMemberEmail });
  const excluded = new Set(personal.map((recipient) => recipient.email));

  const broadcast: { audience: RecipientAudience; recipients: string[] }[] = [];
  if (event.event_type === "rental_payment_changed") {
    broadcast.push({ audience: "observer", recipients: ownerEmails.filter((email) => !excluded.has(email)) });
  } else {
    const { validatorRecipients, ownerObserverRecipients } = getPlanObserverRecipients(ownerEmails, validatorEmails, excluded);
    broadcast.push({ audience: "validator", recipients: validatorRecipients });
    broadcast.push({ audience: "observer", recipients: ownerObserverRecipients });
  }

  for (const channel of channels) {
    for (const recipient of personal) {
      plan.deliveries.push({ channel, audience: recipient.audience, type, recipients: [recipient.email] });
    }
    for (const group of broadcast) {
      if (group.recipients.length > 0) plan.deliveries.push({ channel, audience: group.audience, type, recipients: group.recipients });
    }
  }

  return plan;
};

/** Résumé sans adresse email, pour les journaux : « push:owner:rental_created×1 ». */
export const summarizePlan = (plan: RentalNotificationPlan): string[] =>
  plan.deliveries.map((delivery) => `${delivery.channel}:${delivery.audience}:${delivery.type}×${delivery.recipients.length}`);
