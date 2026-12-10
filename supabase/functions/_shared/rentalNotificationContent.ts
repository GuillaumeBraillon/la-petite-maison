/**
 * rentalNotificationContent.ts — Texte de chaque envoi prévu par `rentalNotificationPlan.ts` (ROADMAP NOTIF-01).
 *
 * Code pur, sans dépendance hors de `_shared` : il tourne dans l'Edge Function
 * `process-notification-outbox` (Deno) et dans les tests Vitest. Il reprend, audience par audience,
 * les messages que construisent `src/services/rentalNotifications.ts` (push) et
 * `src/services/emailNotifications.ts` (email), avec les mêmes textes partagés
 * (`rentalPushMessages.ts`, `emailTemplates.ts`, `calendarEvent.ts`). Un test vérifie que le résultat
 * est identique, au caractère près, à ce qu'envoie le navigateur.
 *
 * Étape 3a (mode « à blanc ») : les messages sont calculés et enregistrés, rien n'est envoyé.
 */

import { buildRentalGoogleCalendarLink, buildRentalIcsDataUrl, buildRentalIcsPublicUrl } from "./calendarEvent.ts";
import { completedTemplate, deletedRentalTemplate, newRentalTemplate, statusChangeTemplate, type EmailTemplate } from "./emailTemplates.ts";
import { formatDate, formatEuro, getDurationDays, getRentalAmountDue, pluralize } from "./notificationFormat.ts";
import { buildCompletedBody, buildStatusMessage, getStatusNotificationTitle, RENTAL_PUSH_MESSAGES, type NotificationRental } from "./rentalPushMessages.ts";
import {
  normalizePlanEmail,
  type OutboxEvent,
  type OutboxEventType,
  type OutboxRentalRow,
  type PlannedDelivery,
  type PushNotificationType,
  type RentalNotificationPlan,
} from "./rentalNotificationPlan.ts";

export type PushContent = { type: PushNotificationType; title: string; body: string };

export type DeliveryContent = { channel: "push"; push: PushContent } | { channel: "email"; email: EmailTemplate };

export type NotificationContentContext = {
  eventType: OutboxEventType;
  rental: NotificationRental;
  ownerName: string;
  subMemberName: string | null;
  ownerEmail: string | null;
  /** Auteur de l'action : son nom s'ajoute aux push (« … par Marie Dupont. »), sauf pour lui-même. */
  actorName: string | null;
  actorEmail: string | null;
  /** URL du projet Supabase, pour le lien .ics des emails de confirmation. */
  supabaseUrl?: string;
};

type ActionKind = "created" | "confirmed" | "rejected" | "pending" | "completed" | "deleted" | "paid" | "unpaid";

const ACTION_LABELS: Record<ActionKind, string> = {
  created: "Demande créée",
  confirmed: "Séjour validé",
  rejected: "Demande refusée",
  pending: "Demande remise en attente",
  completed: "Séjour clôturé",
  deleted: "Location supprimée",
  paid: "Paiement confirmé",
  unpaid: "Paiement annulé",
};

/** Ligne de la file → location au format de l'application (mêmes règles que `mapRentalFromDb`). */
export const toNotificationRental = (row: OutboxRentalRow): NotificationRental => ({
  id: row.id,
  startDate: row.start_date ?? "",
  endDate: row.end_date ?? "",
  guestCount: row.guest_count ?? 0,
  price: row.price ?? 0,
  status: row.status,
  notes: row.notes ?? undefined,
  electricityCost: row.electricity_cost ?? undefined,
  totalPrice: row.total_price ?? undefined,
  actualStartDate: row.actual_start_date ?? undefined,
  actualEndDate: row.actual_end_date ?? undefined,
  isPaid: row.is_paid,
});

const appendActor = (body: string, actorName: string | null, action: ActionKind): string => {
  if (!actorName) return body;
  const actorLine = `${ACTION_LABELS[action]} par ${actorName}.`;
  return body.includes("\n") ? `${body}\n\n${actorLine}` : `${body} ${actorLine}`;
};

const getStatusAction = (rental: NotificationRental): ActionKind =>
  rental.status === "confirmed" ? "confirmed" : rental.status === "rejected" ? "rejected" : "pending";

const getGuestLabel = (count: number): string => `${count} ${pluralize(count, "personne", "personnes")}`;

const isPersonal = (delivery: PlannedDelivery): delivery is PlannedDelivery & { audience: "owner" | "sub_member" } =>
  delivery.audience === "owner" || delivery.audience === "sub_member";

/** Le nom de l'auteur n'apparaît pas dans un message personnel qui lui est adressé. */
const getActorNameFor = (context: NotificationContentContext, delivery: PlannedDelivery): string | null => {
  if (!context.actorName) return null;
  if (isPersonal(delivery) && context.actorEmail && normalizePlanEmail(delivery.recipients[0]) === context.actorEmail) return null;
  return context.actorName;
};

const buildPushContent = (context: NotificationContentContext, delivery: PlannedDelivery): PushContent | null => {
  const { rental, ownerName, subMemberName } = context;
  const startDate = formatDate(rental.startDate);
  const endDate = formatDate(rental.endDate);
  const guests = getGuestLabel(rental.guestCount);
  const actorName = getActorNameFor(context, delivery);
  const messages = RENTAL_PUSH_MESSAGES;
  const push = (title: string, body: string, action: ActionKind): PushContent => ({ type: delivery.type, title, body: appendActor(body, actorName, action) });

  switch (context.eventType) {
    case "rental_created": {
      const params = { subMemberName, ownerName, startDate, endDate, guests };
      const body =
        delivery.audience === "validator"
          ? messages.newRequestForValidators(params)
          : delivery.audience === "observer"
            ? messages.newRequestForOwners(params)
            : delivery.audience === "owner"
              ? messages.newRequestForOwner(params)
              : messages.newRequestForSubMember(params);
      return push(messages.newRequestTitle, body, "created");
    }
    case "rental_status_changed": {
      if (rental.status === "completed") return null;
      if (isPersonal(delivery)) {
        const message = buildStatusMessage(rental, delivery.audience, subMemberName);
        return message ? push(message.title, message.body, getStatusAction(rental)) : null;
      }
      const title = getStatusNotificationTitle(rental.status);
      if (!title) return null;
      const params = { subMemberName, ownerName, status: rental.status, startDate, endDate, guests };
      const body = delivery.audience === "validator" ? messages.statusForValidators(params) : messages.statusForOwnerObservers(params);
      return push(title, body, getStatusAction(rental));
    }
    case "rental_completed": {
      if (isPersonal(delivery)) return push(messages.completedTitle, buildCompletedBody(rental, delivery.audience, subMemberName), "completed");
      const params = {
        subMemberName,
        ownerName,
        startDate,
        endDate,
        guests: rental.guestCount,
        durationDays: getDurationDays(rental.actualStartDate ?? rental.startDate, rental.actualEndDate ?? rental.endDate),
        total: formatEuro(getRentalAmountDue(rental)),
      };
      const body = delivery.audience === "validator" ? messages.completedForValidators(params) : messages.completedForOwners(params);
      return push(messages.completedTitle, body, "completed");
    }
    case "rental_deleted": {
      const params = { subMemberName, ownerName, startDate, endDate, guests };
      const body =
        delivery.audience === "validator"
          ? messages.deletedForValidators(params)
          : delivery.audience === "observer"
            ? messages.deletedForOwners(params)
            : delivery.audience === "owner"
              ? messages.deletedForOwner(params)
              : messages.deletedForSubMember(params);
      return push(messages.deletedTitle, body, "deleted");
    }
    case "rental_payment_changed": {
      const params = { subMemberName, ownerName, startDate, endDate, isPaid: rental.isPaid };
      const body =
        delivery.audience === "owner"
          ? messages.paidForOwner(params)
          : delivery.audience === "sub_member"
            ? messages.paidForSubMember(params)
            : messages.paidForOwners(params);
      return push(rental.isPaid ? messages.paidTitle : messages.unpaidTitle, body, rental.isPaid ? "paid" : "unpaid");
    }
  }
};

/** Liens d'agenda d'un séjour confirmé, construits comme `notifyEmailStatusChange`. */
const buildAgendaLinks = (context: NotificationContentContext): { googleCalendarUrl?: string; otherCalendarsUrl?: string } => {
  if (context.rental.status !== "confirmed") return {};
  const { ownerName, subMemberName, ownerEmail } = context;
  const input = {
    rental: context.rental,
    owner: ownerName
      ? { firstName: ownerName.split(" ")[0] ?? ownerName, lastName: ownerName.split(" ").slice(1).join(" "), email: ownerEmail ?? undefined }
      : undefined,
    subMember: subMemberName ? { label: subMemberName } : undefined,
    supabaseUrl: context.supabaseUrl,
  };
  return {
    googleCalendarUrl: buildRentalGoogleCalendarLink(input),
    otherCalendarsUrl: buildRentalIcsPublicUrl(input) ?? buildRentalIcsDataUrl(input),
  };
};

const buildEmailContent = (context: NotificationContentContext, delivery: PlannedDelivery): EmailTemplate | null => {
  const { rental, ownerName, subMemberName } = context;
  const startDate = formatDate(rental.startDate);
  const endDate = formatDate(rental.endDate);
  const guests = rental.guestCount;
  const recipientRole = delivery.audience;

  switch (context.eventType) {
    case "rental_created":
      return newRentalTemplate({ ownerName, subMemberName, startDate, endDate, guests, recipientRole });
    case "rental_status_changed": {
      const status = rental.status;
      if (status === "completed") return null;
      return statusChangeTemplate({ ownerName, subMemberName, startDate, endDate, guests, status, recipientRole, ...buildAgendaLinks(context) });
    }
    case "rental_completed":
      return completedTemplate({
        ownerName,
        subMemberName,
        startDate,
        endDate,
        actualStartDate: rental.actualStartDate ? formatDate(rental.actualStartDate) : undefined,
        actualEndDate: rental.actualEndDate ? formatDate(rental.actualEndDate) : undefined,
        guests,
        durationDays: getDurationDays(rental.actualStartDate ?? rental.startDate, rental.actualEndDate ?? rental.endDate),
        total: formatEuro(getRentalAmountDue(rental)),
        electricityCost: rental.electricityCost != null ? formatEuro(rental.electricityCost) : undefined,
        recipientRole,
      });
    case "rental_deleted":
      return deletedRentalTemplate({ ownerName, subMemberName, startDate, endDate, guests, recipientRole });
    case "rental_payment_changed":
      // Le paiement ne part qu'en push.
      return null;
  }
};

/** Message d'un envoi prévu par le plan, ou null si l'événement n'en produit pas sur ce canal. */
export const buildDeliveryContent = (context: NotificationContentContext, delivery: PlannedDelivery): DeliveryContent | null => {
  if (delivery.channel === "push") {
    const push = buildPushContent(context, delivery);
    return push ? { channel: "push", push } : null;
  }
  const email = buildEmailContent(context, delivery);
  return email ? { channel: "email", email } : null;
};

export type PlannedMessage = { delivery: PlannedDelivery; content: DeliveryContent | null };

/** Messages de tous les envois d'un plan, dans l'ordre du plan. */
export const buildPlannedMessages = (event: OutboxEvent, plan: RentalNotificationPlan, supabaseUrl?: string): PlannedMessage[] => {
  const context: NotificationContentContext = {
    eventType: event.event_type,
    rental: toNotificationRental(event.rental),
    ownerName: plan.ownerName,
    subMemberName: plan.subMemberName,
    ownerEmail: plan.ownerEmail,
    actorName: plan.actorName,
    actorEmail: plan.actorEmail,
    supabaseUrl,
  };
  return plan.deliveries.map((delivery) => ({ delivery, content: buildDeliveryContent(context, delivery) }));
};
