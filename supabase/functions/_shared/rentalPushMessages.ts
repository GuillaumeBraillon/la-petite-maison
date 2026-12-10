/**
 * rentalPushMessages.ts — Textes des notifications push de location.
 *
 * Code pur, sans dépendance hors de `_shared` : il sert à l'application (`PUSH_MESSAGES.rental`
 * dans `src/services/messageCatalog.ts`, `src/services/rentalMessageBuilder.ts`) et aux Edge
 * Functions (Deno), pour que le serveur écrive exactement les mêmes push (ROADMAP NOTIF-01).
 */

import { formatDate, formatEuro, formatEuroPerDay, getDurationDays, getRentalAmountDue, hasActualDatesChanged, pluralize } from "./notificationFormat.ts";

export type NotificationRentalStatus = "pending" | "confirmed" | "rejected" | "completed";

/** Champs d'une location utiles aux notifications (camelCase, comme `Rental` dans l'application). */
export type NotificationRental = {
  id: string;
  startDate: string;
  endDate: string;
  actualStartDate?: string;
  actualEndDate?: string;
  guestCount: number;
  price: number;
  electricityCost?: number | null;
  totalPrice?: number | null;
  status: NotificationRentalStatus;
  isPaid: boolean;
  notes?: string;
};

export const RENTAL_PUSH_MESSAGES = {
  contextLabel: (params: { subMemberName: string | null; ownerName: string }): string => {
    const { subMemberName, ownerName } = params;
    if (subMemberName) return `${subMemberName} (propriétaire: ${ownerName})`;
    return ownerName;
  },
  newRequestTitle: "Nouvelle demande de location",
  /**
   * Message pour les éditeurs (utilisé en interne pour résumer une demande).
   */
  newRequestForEditors: (params: { subMemberName: string | null; ownerName: string; startDate: string; endDate: string; guests: string }): string => {
    const { subMemberName, ownerName, startDate, endDate, guests } = params;
    if (subMemberName) {
      return `Nouvelle demande de ${subMemberName} via ${ownerName}, du ${startDate} au ${endDate} (${guests}). Elle est en attente de validation.`;
    }
    return `Nouvelle demande de ${ownerName}, du ${startDate} au ${endDate} (${guests}). Elle est en attente de validation.`;
  },
  /**
   * Message destiné au propriétaire principal pour sa demande.
   */
  newRequestForOwner: (params: { subMemberName: string | null; startDate: string; endDate: string; guests: string }): string => {
    const { subMemberName, startDate, endDate, guests } = params;
    if (subMemberName) {
      return `La demande de ${subMemberName}, du ${startDate} au ${endDate} (${guests}), est en attente de validation.`;
    }
    return `Votre demande du ${startDate} au ${endDate} (${guests}) est en attente de validation.`;
  },
  /**
   * Message destiné au membre demandeur.
   */
  newRequestForSubMember: (params: { startDate: string; endDate: string; guests: string }): string => {
    const { startDate, endDate, guests } = params;
    return `Votre demande du ${startDate} au ${endDate} (${guests}) est en attente de validation.`;
  },
  /**
   * Message broadcast aux propriétaires (observers) annonçant une nouvelle demande.
   */
  newRequestForOwners: (params: { subMemberName: string | null; ownerName: string; startDate: string; endDate: string; guests: string }): string => {
    const { subMemberName, ownerName, startDate, endDate, guests } = params;
    const target = subMemberName ? `${subMemberName} via ${ownerName}` : ownerName;
    return `Nouvelle demande pour ${target}, du ${startDate} au ${endDate} (${guests}).`;
  },
  /**
   * Message destiné aux validateurs (admins + owners éditeurs) avec demande de validation.
   */
  newRequestForValidators: (params: { subMemberName: string | null; ownerName: string; startDate: string; endDate: string; guests: string }): string => {
    const { subMemberName, ownerName, startDate, endDate, guests } = params;
    const target = subMemberName ? `${subMemberName} via ${ownerName}` : ownerName;
    return `Nouvelle demande pour ${target}, du ${startDate} au ${endDate} (${guests}). Validation requise.`;
  },
  statusConfirmedTitle: "Séjour confirmé",
  statusRejectedTitle: "Demande refusée",
  statusPendingTitle: "Demande en attente",
  /**
   * Message pour les propriétaires observateurs décrivant le changement de statut.
   */
  statusForOwnerObservers: (params: {
    subMemberName: string | null;
    ownerName: string;
    status: "pending" | "confirmed" | "rejected";
    startDate: string;
    endDate: string;
    guests: string;
  }): string => {
    const { subMemberName, ownerName, status, startDate, endDate, guests } = params;
    const target = subMemberName ? `${subMemberName} via ${ownerName}` : ownerName;
    if (status === "confirmed") {
      return `Le séjour de ${target}, du ${startDate} au ${endDate} (${guests}), est confirmé.`;
    }
    if (status === "rejected") {
      return `La demande de ${target}, du ${startDate} au ${endDate} (${guests}), a été refusée.`;
    }
    return `La demande de ${target}, du ${startDate} au ${endDate} (${guests}), est en attente de validation.`;
  },
  /**
   * Message pour les validateurs décrivant le changement de statut et l'action requise le cas échéant.
   */
  statusForValidators: (params: {
    subMemberName: string | null;
    ownerName: string;
    status: "pending" | "confirmed" | "rejected";
    startDate: string;
    endDate: string;
    guests: string;
  }): string => {
    const { subMemberName, ownerName, status, startDate, endDate, guests } = params;
    const target = subMemberName ? `${subMemberName} via ${ownerName}` : ownerName;
    if (status === "confirmed") {
      return `Le séjour de ${target}, du ${startDate} au ${endDate} (${guests}), est confirmé.`;
    }
    if (status === "rejected") {
      return `La demande de ${target}, du ${startDate} au ${endDate} (${guests}), a été refusée.`;
    }
    return `La demande de ${target}, du ${startDate} au ${endDate} (${guests}), est en attente. Action de validation requise.`;
  },
  /**
   * Préfixe réutilisable pour construire le corps des messages de statut
   * en distinguant le destinataire (owner / sub_member).
   */
  statusBodyPrefix: (params: {
    recipient: "owner" | "sub_member";
    subMemberName: string | null;
    startDate: string;
    endDate: string;
    guests: string;
  }): { demand: string; stay: string } => {
    const { recipient, subMemberName, startDate, endDate, guests } = params;
    const demand =
      subMemberName && recipient === "owner"
        ? `La demande de ${subMemberName}, du ${startDate} au ${endDate}, pour ${guests}`
        : `Votre demande du ${startDate} au ${endDate}, pour ${guests}`;
    const stay =
      subMemberName && recipient === "owner"
        ? `Le séjour de ${subMemberName}, du ${startDate} au ${endDate}, pour ${guests}`
        : `Votre séjour du ${startDate} au ${endDate}, pour ${guests}`;
    return { demand, stay };
  },
  completedTitle: "Séjour terminé — Récapitulatif",
  /**
   * En-tête pour le message de récapitulatif de fin de séjour selon le destinataire.
   */
  completedHeader: (params: { recipient: "owner" | "sub_member"; subMemberName: string | null }): string => {
    const { recipient, subMemberName } = params;
    if (recipient === "owner" && subMemberName) {
      return `Séjour de ${subMemberName}`;
    }
    return "Votre séjour";
  },
  /**
   * Message récapitulatif envoyé aux propriétaires observateurs après clôture.
   */
  completedForOwners: (params: {
    subMemberName: string | null;
    ownerName: string;
    startDate: string;
    endDate: string;
    guests: number;
    durationDays: number;
    total: string;
  }): string => {
    const { subMemberName, ownerName, startDate, endDate, guests, durationDays, total } = params;
    const target = subMemberName ? `${subMemberName} via ${ownerName}` : ownerName;
    return `Séjour terminé pour ${target}, du ${startDate} au ${endDate} (${durationDays} nuit${durationDays > 1 ? "s" : ""}, ${guests} pers.). Total: ${total}.`;
  },
  /**
   * Message récapitulatif envoyé aux validateurs après clôture.
   */
  completedForValidators: (params: {
    subMemberName: string | null;
    ownerName: string;
    startDate: string;
    endDate: string;
    guests: number;
    durationDays: number;
    total: string;
  }): string => {
    const { subMemberName, ownerName, startDate, endDate, guests, durationDays, total } = params;
    const target = subMemberName ? `${subMemberName} via ${ownerName}` : ownerName;
    return `Séjour clôturé pour ${target}, du ${startDate} au ${endDate} (${durationDays} nuit${durationDays > 1 ? "s" : ""}, ${guests} pers.). Total final: ${total}.`;
  },
  deletedTitle: "Location supprimée",
  /**
   * Message pour le propriétaire principal lorsque sa location est supprimée.
   */
  deletedForOwner: (params: { subMemberName: string | null; startDate: string; endDate: string; guests: string }): string => {
    const { subMemberName, startDate, endDate, guests } = params;
    if (subMemberName) {
      return `La location de ${subMemberName}, du ${startDate} au ${endDate} (${guests}), a été supprimée.`;
    }
    return `Votre location du ${startDate} au ${endDate} (${guests}) a été supprimée.`;
  },
  /**
   * Message pour le membre lorsque sa location est supprimée.
   */
  deletedForSubMember: (params: { startDate: string; endDate: string; guests: string }): string => {
    const { startDate, endDate, guests } = params;
    return `Votre location du ${startDate} au ${endDate} (${guests}) a été supprimée.`;
  },
  /**
   * Message broadcast aux propriétaires annonçant la suppression d'une location.
   */
  deletedForOwners: (params: { subMemberName: string | null; ownerName: string; startDate: string; endDate: string; guests: string }): string => {
    const { subMemberName, ownerName, startDate, endDate, guests } = params;
    const target = subMemberName ? `${subMemberName} via ${ownerName}` : ownerName;
    return `La location de ${target}, du ${startDate} au ${endDate} (${guests}), a été supprimée.`;
  },
  /**
   * Message envoyé aux validateurs lorsqu'une location est supprimée.
   */
  deletedForValidators: (params: { subMemberName: string | null; ownerName: string; startDate: string; endDate: string; guests: string }): string => {
    const { subMemberName, ownerName, startDate, endDate, guests } = params;
    const target = subMemberName ? `${subMemberName} via ${ownerName}` : ownerName;
    return `Suppression de location: ${target}, du ${startDate} au ${endDate} (${guests}).`;
  },
  paidTitle: "Paiement confirmé",
  unpaidTitle: "Paiement annulé",
  /**
   * Message de paiement pour le propriétaire principal.
   */
  paidForOwner: (params: { subMemberName: string | null; startDate: string; endDate: string; isPaid: boolean }): string => {
    const { subMemberName, startDate, endDate, isPaid } = params;
    const action = isPaid ? "a été confirmé" : "a été annulé";
    if (subMemberName) {
      return `Le paiement du séjour de ${subMemberName}, du ${startDate} au ${endDate}, ${action}.`;
    }
    return `Le paiement de votre séjour du ${startDate} au ${endDate} ${action}.`;
  },
  /**
   * Message de paiement pour le sous-membre.
   */
  paidForSubMember: (params: { startDate: string; endDate: string; isPaid: boolean }): string => {
    const { startDate, endDate, isPaid } = params;
    const action = isPaid ? "a été confirmé" : "a été annulé";
    return `Le paiement de votre séjour du ${startDate} au ${endDate} ${action}.`;
  },
  /**
   * Message broadcast aux propriétaires observateurs.
   */
  paidForOwners: (params: { subMemberName: string | null; ownerName: string; startDate: string; endDate: string; isPaid: boolean }): string => {
    const { subMemberName, ownerName, startDate, endDate, isPaid } = params;
    const target = subMemberName ? `${subMemberName} via ${ownerName}` : ownerName;
    const action = isPaid ? "marqué comme payé" : "marqué comme non payé";
    return `Le séjour de ${target}, du ${startDate} au ${endDate}, a été ${action}.`;
  },
} as const;

/**
 * Type interne décrivant le payload simplifié d'une notification de statut.
 */
export type StatusMessage = {
  title: string;
  body: string;
  type: "rental_confirmed" | "rental_rejected" | "request_pending" | "rental_completed";
};

/**
 * Convertit un `RentalStatus` en type de notification push.
 * @param status - Statut de la location.
 * @returns Le type de notification push correspondant, ou `null` si non applicable.
 */
export const getStatusNotificationType = (status: NotificationRentalStatus): StatusMessage["type"] | null => {
  switch (status) {
    case "confirmed":
      return "rental_confirmed";
    case "rejected":
      return "rental_rejected";
    case "pending":
      return "request_pending";
    default:
      return null;
  }
};

/**
 * Retourne le titre localisé associé à un statut de location.
 * @param status - Statut de la location.
 * @returns Le titre de notification ou `null` si non applicable.
 */
export const getStatusNotificationTitle = (status: NotificationRentalStatus): string | null => {
  switch (status) {
    case "confirmed":
      return RENTAL_PUSH_MESSAGES.statusConfirmedTitle;
    case "rejected":
      return RENTAL_PUSH_MESSAGES.statusRejectedTitle;
    case "pending":
      return RENTAL_PUSH_MESSAGES.statusPendingTitle;
    default:
      return null;
  }
};

/**
 * Indique si un statut doit déclencher une diffusion aux observers/validateurs.
 * @param status - Statut de la location.
 * @returns `true` si le statut est diffuse (pending/confirmed/rejected).
 */
export const isBroadcastStatus = (status: NotificationRentalStatus): status is "pending" | "confirmed" | "rejected" => {
  return status === "pending" || status === "confirmed" || status === "rejected";
};

/**
 * Construit le message (titre + corps + type) à envoyer à un destinataire
 * personnel (propriétaire ou membre) en fonction du statut.
 *
 * @param rental - Objet `Rental` concerné.
 * @param recipient - Type de destinataire : `owner` ou `sub_member`.
 * @param subMemberName - Nom du membre si présent.
 * @returns Un objet `StatusMessage` ou `null` si aucun message applicable.
 */
export const buildStatusMessage = (rental: NotificationRental, recipient: "owner" | "sub_member", subMemberName: string | null): StatusMessage | null => {
  const sd = formatDate(rental.startDate);
  const ed = formatDate(rental.endDate);
  const guests = `${rental.guestCount} ${pluralize(rental.guestCount, "personne", "personnes")}`;

  const { demand, stay } = RENTAL_PUSH_MESSAGES.statusBodyPrefix({
    recipient,
    subMemberName,
    startDate: sd,
    endDate: ed,
    guests,
  });

  switch (rental.status) {
    case "confirmed":
      return {
        type: "rental_confirmed",
        title: RENTAL_PUSH_MESSAGES.statusConfirmedTitle,
        body: `${stay} est confirmé.`,
      };
    case "rejected":
      return {
        type: "rental_rejected",
        title: RENTAL_PUSH_MESSAGES.statusRejectedTitle,
        body: `${demand} a été refusée.`,
      };
    case "pending":
      return {
        type: "request_pending",
        title: RENTAL_PUSH_MESSAGES.statusPendingTitle,
        body: `${demand} est en attente de validation.`,
      };
    default:
      return null;
  }
};

/**
 * Construit le corps textuel détaillé envoyé lors de la clôture d'une
 * location (`completed`). Inclut dates, durée, prix et consommation.
 *
 * @param rental - Objet `Rental` avec les champs financiers et dates.
 * @param recipient - `owner` ou `sub_member` pour adapter l'en-tête.
 * @param subMemberName - Nom du membre si applicable.
 * @returns Le texte complet du message (multi-lignes).
 */
export const buildCompletedBody = (rental: NotificationRental, recipient: "owner" | "sub_member", subMemberName: string | null): string => {
  const sd = formatDate(rental.startDate);
  const ed = formatDate(rental.endDate);
  const asd = rental.actualStartDate ? formatDate(rental.actualStartDate) : null;
  const aed = rental.actualEndDate ? formatDate(rental.actualEndDate) : null;

  const datesChanged = Boolean(asd && aed && hasActualDatesChanged(rental));
  const effectiveStartDate = rental.actualStartDate ?? rental.startDate;
  const effectiveEndDate = rental.actualEndDate ?? rental.endDate;
  const durationDays = getDurationDays(effectiveStartDate, effectiveEndDate);
  const electricityPerDay = rental.electricityCost !== undefined && rental.electricityCost !== null ? rental.electricityCost / durationDays : null;

  const lines: string[] = [];
  lines.push(RENTAL_PUSH_MESSAGES.completedHeader({ recipient, subMemberName }));
  lines.push("");
  lines.push(`Dates prévues : ${sd} → ${ed}`);
  if (datesChanged) {
    lines.push(`Dates réelles : ${asd} → ${aed}`);
  }
  lines.push("");
  lines.push(`Durée : ${durationDays} ${pluralize(durationDays, "nuit", "nuits")}`);
  lines.push(`Nombre de personnes : ${rental.guestCount}`);
  lines.push(`Location : ${formatEuro(rental.price)}`);
  if (rental.electricityCost !== undefined && rental.electricityCost !== null) {
    lines.push(`Consommation électrique : ${formatEuro(rental.electricityCost)} (${formatEuroPerDay(electricityPerDay ?? 0)})`);
  }
  const total = getRentalAmountDue(rental);
  lines.push(`Total : ${formatEuro(total)}`);

  return lines.join("\n");
};
