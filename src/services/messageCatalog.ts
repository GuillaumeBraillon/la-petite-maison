/**
 * Catalogue des messages courts affichés en toast.
 *
 * Structure :
 * - `common` : messages génériques
 * - `rental`, `member`, `notification` : messages spécifiques par domaine
 *
 * Les entrées peuvent être des objets statiques `{ title, message }` ou des
 * fonctions retournant ces objets (utile pour injecter des données runtime).
 */

import { RENTAL_PUSH_MESSAGES } from "../../supabase/functions/_shared/rentalPushMessages.ts";

/** Messages des erreurs levées par la couche service (affichés dans les toasts d'erreur). */
export const SERVICE_ERROR_MESSAGES = {
  rentalStatusConflict: "Le statut de cette location a été modifié entre-temps. Rechargez la page et réessayez.",
  rentalNotUpdated: "La location est introuvable ou vous n'avez pas le droit de la modifier.",
  memberNotDeleted: "Le membre n'a pas été supprimé : il est introuvable, ou vos droits ne le permettent pas.",
  contributionScheduleNotDeleted:
    "La configuration n'a pas été supprimée : elle est introuvable, un versement y est déjà rattaché, ou vos droits ne le permettent pas.",
  publicPageImageNotDeleted: "La photo n'a pas été supprimée : elle est introuvable, ou vos droits ne le permettent pas.",
  suggestionNotDeleted: "Le message n'a pas été supprimé : il est introuvable, ou vos droits ne le permettent pas.",
  rentalNotDeleted: "La location n'a pas été supprimée : elle est introuvable, ou seul un validateur peut supprimer une location payée ou terminée.",
};

export const TOAST_MESSAGES = {
  common: {
    errorTitle: "Erreur",
  },
  rental: {
    updated: {
      title: "Location modifiée",
      message: "La location a été mise à jour.",
    },
    created: {
      title: "Demande envoyée",
      message: "La demande de location a été créée.",
    },
    saveError: {
      title: "Erreur",
      message: "Impossible d'enregistrer la location.",
    },
    deleted: {
      title: "Location supprimée",
      message: "La location a été supprimée.",
    },
    deleteError: {
      title: "Erreur",
      message: "Impossible de supprimer la location.",
    },
    statusUpdated: (statusLabel: string) => ({
      title: "Statut mis à jour",
      message: `Le statut est maintenant « ${statusLabel} ».`,
    }),
    statusError: {
      title: "Erreur",
      message: "Impossible de modifier le statut.",
    },
    unchanged: {
      title: "Aucune modification",
      message: "La location n'a pas été modifiée.",
    },
    requeued: {
      title: "Location repassée en attente",
      message: "Les dates ont changé : un validateur doit valider à nouveau cette location. Il vient d'être prévenu.",
    },
    paymentConfirmed: {
      title: "Paiement confirmé",
      message: "La location est marquée comme payée.",
    },
    paymentCancelled: {
      title: "Paiement annulé",
      message: "La location est marquée comme non payée.",
    },
    paymentError: {
      title: "Erreur paiement",
      message: "Impossible de modifier l'état du paiement.",
    },
    /** Actions refusées par `getRentalActionPermissions` (titre du toast + message par action). */
    denied: {
      title: "Action non autorisée",
      create: "Vous n'avez pas les droits pour créer une location.",
      edit: "Vous n'avez pas les droits pour modifier cette location.",
      status: "Vous n'avez pas les droits pour modifier le statut de cette location.",
      delete: "Vous n'avez pas les droits pour supprimer cette location.",
      payment: "Vous n'avez pas les droits pour modifier le paiement de cette location.",
    },
  },
  member: {
    updated: {
      title: "Membre modifié",
      message: "Le membre a été mis à jour.",
    },
    created: {
      title: "Membre créé",
      message: "Le membre a été ajouté.",
    },
    saveError: {
      title: "Erreur",
      message: "Impossible d'enregistrer le membre.",
    },
    /**
     * Message de toast après suppression d'un membre.
     * @param fullName - Nom complet du membre supprimé.
     */
    deleted: (fullName: string) => ({
      title: "Membre supprimé",
      message: `${fullName} a été supprimé.`,
    }),
    deleteError: {
      title: "Erreur",
      message: "Impossible de supprimer le membre.",
    },
    /**
     * Message de toast lorsque l'accès d'un utilisateur est autorisé.
     * @param fullName - Nom complet de l'utilisateur autorisé.
     */
    authorized: (fullName: string) => ({
      title: "Utilisateur autorisé",
      message: `${fullName} peut maintenant accéder à l'application.`,
    }),
    authorizeError: {
      title: "Erreur",
      message: "Impossible d'autoriser l'utilisateur.",
    },
    authUpdated: (isAllowed: boolean) => ({
      title: "Autorisation mise à jour",
      message: isAllowed ? "L'accès a été autorisé." : "L'accès a été retiré.",
    }),
    authUpdateError: {
      title: "Erreur",
      message: "Impossible de modifier l'autorisation.",
    },
    /**
     * Message de toast après envoi d'un email de réinitialisation.
     * @param fullName - Nom complet de la personne destinataire.
     */
    passwordResetSent: (fullName: string) => ({
      title: "Email envoyé",
      message: `Lien de réinitialisation envoyé à ${fullName}.`,
    }),
    passwordResetError: {
      title: "Erreur",
      message: "Impossible d'envoyer le lien de réinitialisation.",
    },
    passwordResetNoEmail: "Ce membre n'a pas d'email renseigné.",
  },
  notification: {
    /**
     * Message de confirmation de suppression d'une notification.
     */
    deleted: {
      title: "Notification supprimée",
      message: "La notification a été supprimée.",
    },
    deletedAll: {
      title: "Notifications supprimées",
      message: "Les notifications lues affichées ont été supprimées.",
    },
    deleteError: {
      title: "Erreur",
      message: "Impossible de supprimer la notification.",
    },
    deleteAllError: {
      title: "Erreur",
      message: "Impossible de supprimer les notifications lues affichées.",
    },
  },
  suggestion: {
    created: {
      title: "Message publié",
      message: "Votre message a été publié.",
    },
    updated: {
      title: "Message modifié",
      message: "Le message a été mis à jour.",
    },
    deleted: {
      title: "Message supprimé",
      message: "Le message a été supprimé.",
    },
    saveError: {
      title: "Erreur",
      message: "Impossible d'enregistrer le message.",
    },
    deleteError: {
      title: "Erreur",
      message: "Impossible de supprimer le message.",
    },
    voteError: {
      title: "Erreur",
      message: "Impossible d'enregistrer votre vote.",
    },
  },
  financial: {
    scheduleReactivated: {
      title: "Configuration réactivée",
      message: "Les échéances prévues sont de nouveau actives.",
    },
    transactionCreated: {
      title: "Mouvement ajouté",
      message: "Le mouvement financier a été enregistré.",
    },
    transactionUpdated: {
      title: "Mouvement modifié",
      message: "Le mouvement financier a été mis à jour.",
    },
    transactionArchived: {
      title: "Mouvement supprimé",
      message: "Le mouvement financier a été retiré des comptes.",
    },
    transactionError: {
      title: "Erreur",
      message: "Impossible d'enregistrer le mouvement financier.",
    },
    categoryCreated: {
      title: "Catégorie ajoutée",
      message: "La catégorie est disponible pour les prochains mouvements.",
    },
    categoryUpdated: {
      title: "Catégorie mise à jour",
      message: "La catégorie a été mise à jour.",
    },
    categoryError: {
      title: "Erreur",
      message: "Impossible de modifier la catégorie.",
    },
    scheduleCreated: {
      title: "Versements configurés",
      message: "Les échéances prévues ont été ajoutées au suivi.",
    },
    scheduleUpdated: {
      title: "Versements modifiés",
      message: "La configuration des versements a été mise à jour.",
    },
    scheduleDeleted: {
      title: "Configuration supprimée",
      message: "La configuration des versements a été supprimée.",
    },
    scheduleDeactivated: {
      title: "Configuration arrêtée",
      message: "Les anciennes échéances sont conservées.",
    },
    scheduleError: {
      title: "Erreur",
      message: "Impossible d'enregistrer la configuration des versements.",
    },
  },
} as const;

/** Nom affiché dans les push et emails quand le membre concerné est introuvable (ROADMAP NOTIF-02). */
export const UNKNOWN_MEMBER_NAME = "membre inconnu";

export const PUSH_MESSAGES = {
  /** Publication dans la page Suggestions (ROADMAP NOTIF-03). */
  suggestion: {
    postedTitle: "Nouvelle suggestion 💡",
    replyTitle: "Nouvelle réponse à une suggestion 💬",
    body: (params: { authorName: string; excerpt: string }): string => `${params.authorName} : « ${params.excerpt} »`,
  },
  memberAccess: {
    pendingTitle: "Nouvel utilisateur en attente",
    /**
     * Corps de notification pour un nouvel utilisateur en attente.
     * @param params.fullName - Nom complet si disponible, sinon null.
     * @param params.email - Email de l'utilisateur.
     */
    pendingBody: (params: { fullName: string | null; email: string }): string => {
      const { fullName, email } = params;
      if (fullName && fullName.trim().length > 0) {
        return `${fullName} (${email}) a rejoint l'application et attend une autorisation.`;
      }
      return `${email} a rejoint l'application et attend une autorisation.`;
    },
  },
  /** Locations : textes partagés avec les Edge Functions (ROADMAP NOTIF-01). */
  rental: RENTAL_PUSH_MESSAGES,
} as const;
