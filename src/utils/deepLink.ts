import type { AppView } from "../components/app/AppShellLayout";
import { RENTAL_STATUS_LIST } from "../services/rentalStatus";
import type { Member, RentalStatus } from "../types";

/** Vue à ouvrir depuis un lien d'email ou de notification (`?view=rentals&status=pending`). */
export interface DeepLinkTarget {
  view: AppView;
  statusFilter?: RentalStatus;
  ownerFilter?: string;
}

const isRentalStatus = (value: string | null): value is RentalStatus => value !== null && (RENTAL_STATUS_LIST as string[]).includes(value);

/**
 * Lit la vue demandée dans l'URL. Pour les locations, le filtre propriétaire est
 * pré-sélectionné selon le rôle : un owner lecteur voit les siennes, un sub_member
 * celles de son propriétaire. Renvoie `null` si l'URL ne demande aucune vue connue.
 */
export const parseDeepLink = (search: string, member: Pick<Member, "id" | "role" | "isEditor" | "ownerId"> | null): DeepLinkTarget | null => {
  const params = new URLSearchParams(search);
  const view = params.get("view");

  if (view === "rentals") {
    const status = params.get("status");
    let ownerFilter: string | undefined;
    if (member?.role === "owner" && !member.isEditor) {
      ownerFilter = member.id;
    } else if (member?.role === "sub_member" && member.ownerId) {
      ownerFilter = member.ownerId;
    }
    return { view: "rentals", statusFilter: isRentalStatus(status) ? status : undefined, ownerFilter };
  }

  // Liens des emails de calendrier et des notifications de suggestions (ROADMAP NOTIF-03).
  if (view === "calendar" || view === "suggestions") {
    return { view };
  }

  return null;
};

/** Retire `?view=…` de l'URL, pour qu'un rechargement ne rouvre pas la même vue. */
export const clearDeepLinkFromUrl = (): void => {
  if (new URLSearchParams(window.location.search).has("view")) {
    window.history.replaceState({}, "", window.location.pathname);
  }
};
