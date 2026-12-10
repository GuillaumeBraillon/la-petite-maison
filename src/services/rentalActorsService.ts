import { logger } from "./logger";
import { supabase } from "./supabaseClient";
import { normalizeEmail } from "../utils/rentalUtils";
import { UNKNOWN_MEMBER_NAME } from "./messageCatalog";
import { mapMemberContactFromDb } from "./apiMappers";
import { MEMBER_CONTACT_COLUMNS, type DbMemberContact } from "./dbTypes";
import type { Rental } from "../types";

/**
 * Services d'accès aux acteurs métier et aux audiences de notification.
 *
 * Fournit des helpers pour récupérer les noms/emails du propriétaire et du
 * membre liés à une `Rental`, ainsi que les listes d'emails des
 * propriétaires observateurs et des validateurs (admins + owners éditeurs).
 */

export type RentalActors = {
  ownerName: string;
  subMemberName: string | null;
  ownerEmail: string | null;
  subMemberEmail: string | null;
};

export type NotificationAudiences = {
  ownerEmails: string[];
  validatorEmails: string[];
};

/**
 * Récupère les informations (nom, email) du propriétaire et du membre
 * associés à une `rental` donnée.
 *
 * La lecture est retentée une fois en cas d'erreur (réseau). Si elle échoue encore, ou si
 * le propriétaire n'existe plus, le nom vaut `UNKNOWN_MEMBER_NAME` et l'email `null`.
 *
 * @param rental - Objet `Rental` dont on extrait `ownerId` et `subMemberId`.
 */
export const getRentalActors = async (rental: Rental): Promise<RentalActors> => {
  const memberIds = [rental.ownerId, rental.subMemberId].filter((id): id is string => Boolean(id));

  const readMembers = () => supabase.from("members").select(MEMBER_CONTACT_COLUMNS).in("id", memberIds);
  let { data, error } = await readMembers();
  if (error) {
    // Une erreur réseau passagère ne doit pas faire partir des messages avec un nom de repli.
    ({ data, error } = await readMembers());
  }

  if (error) {
    logger.error("[rentalNotifications] getRentalActors:", error);
    return {
      ownerName: UNKNOWN_MEMBER_NAME,
      subMemberName: null,
      ownerEmail: null,
      subMemberEmail: null,
    };
  }

  const members = ((data ?? []) as DbMemberContact[]).map(mapMemberContactFromDb).map((member) => ({
    ...member,
    fullName: `${member.firstName} ${member.lastName}`.trim(),
  }));

  const ownerMember = members.find((member) => member.id === rental.ownerId);
  const subMember = members.find((member) => member.id === rental.subMemberId);

  return {
    ownerName: ownerMember?.fullName || UNKNOWN_MEMBER_NAME,
    subMemberName: subMember?.fullName || null,
    ownerEmail: normalizeEmail(ownerMember?.email),
    subMemberEmail: normalizeEmail(subMember?.email),
  };
};

export const getNotificationAudiences = async (): Promise<NotificationAudiences> => {
  /**
   * Récupère les listes d'emails pour les audiences de notification.
   *
   * - `ownerEmails` : emails normalisés des propriétaires (role = "owner").
   * - `validatorEmails` : emails des admins et owners avec `is_editor = true`.
   *
   * En cas d'erreur, un objet vide est retourné et l'erreur est loggée.
   */
  const { data, error } = await supabase
    .from("members")
    .select(MEMBER_CONTACT_COLUMNS)
    .in("role", ["owner", "admin"])
    .eq("is_allowed", true)
    .not("email", "is", null);

  if (error) {
    logger.error("[rentalNotifications] getNotificationAudiences:", error);
    return { ownerEmails: [], validatorEmails: [] };
  }

  const rows = ((data ?? []) as DbMemberContact[]).map(mapMemberContactFromDb);

  const ownerEmails = new Set<string>();
  const validatorEmails = new Set<string>();

  rows.forEach((row) => {
    const normalizedEmail = normalizeEmail(row.email);
    if (!normalizedEmail) return;

    if (row.role === "owner") {
      ownerEmails.add(normalizedEmail);
    }

    if (row.role === "admin" || (row.role === "owner" && row.isEditor)) {
      validatorEmails.add(normalizedEmail);
    }
  });

  return {
    ownerEmails: Array.from(ownerEmails),
    validatorEmails: Array.from(validatorEmails),
  };
};
