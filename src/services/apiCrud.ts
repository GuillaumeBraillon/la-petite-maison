// ============================================================
// apiCrud.ts — CREATE / UPDATE / DELETE
// Toutes les conversions passent par apiMappers.ts
// ============================================================

import { supabase } from "./supabaseClient";
import type { User } from "@supabase/supabase-js";
import { getAuthProvider } from "./authProvider";
import { getPublicPageImageUrl } from "./api";
import {
  mapMemberAuthLinkToDb,
  mapMemberFromDb,
  mapMemberToDb,
  mapRentalFromDb,
  mapRentalToDb,
  mapFinancialTransactionFromDb,
  mapFinancialTransactionToDb,
  mapFinancialCategoryFromDb,
  mapFinancialCategoryToDb,
  mapOwnerContributionScheduleFromDb,
  mapOwnerContributionScheduleToDb,
  mapPublicPageFromDb,
  mapPublicPageImageFromDb,
  mapPublicPageImageToDb,
  mapPublicPageToDb,
  mapSuggestionMessageFromDb,
  mapSuggestionMessageToDb,
  mapSuggestionVoteFromDb,
} from "./apiMappers";
import type {
  DbMember,
  DbRental,
  DbFinancialTransaction,
  DbFinancialCategory,
  DbOwnerContributionSchedule,
  DbPublicPage,
  DbPublicPageImage,
  DbFeedbackMessage,
  DbFeedbackVote,
} from "./dbTypes";
import type {
  Member,
  Rental,
  RentalStatus,
  FinancialCategory,
  FinancialTransaction,
  FinancialTransactionInput,
  FinancialTransactionType,
  OwnerContributionSchedule,
  OwnerContributionScheduleInput,
  PublicPageContent,
  PublicPageImage,
  SuggestionMessage,
  SuggestionVote,
} from "../types";
import { notifyNewRental, notifyStatusChange, notifyCompleted, notifyDeletedRental } from "./rentalNotifications";
import { notifyEmailNewRental, notifyEmailStatusChange, notifyEmailCompleted, notifyEmailDeletedRental } from "./emailNotifications";
import { SERVICE_ERROR_MESSAGES } from "./messageCatalog";
import { isLocalEnv } from "../utils/env";
import { notifySuggestionPosted } from "./suggestionNotifications";
import { logger } from "./logger";

// ------------------------------------------------------------
// Member CRUD
// ------------------------------------------------------------

/** Note la connexion sur la fiche membre de cet email et la relie au compte (date, identifiant, fournisseur). */
export const recordMemberLogin = async (user: User): Promise<void> => {
  if (!user.email) return;
  const normalizedEmail = user.email.trim().toLowerCase();
  const { error } = await supabase
    .from("members")
    .update(
      mapMemberAuthLinkToDb({
        lastLogin: new Date().toISOString(),
        authUserId: user.id,
        email: normalizedEmail,
        authProvider: getAuthProvider(user) ?? undefined,
      })
    )
    .eq("email", normalizedEmail);

  if (error) throw error;
};

export const createMember = async (member: Omit<Member, "id" | "createdAt" | "updatedAt">): Promise<Member> => {
  const dbPayload = mapMemberToDb(member);
  const { data, error } = await supabase.from("members").insert(dbPayload).select().single();

  if (error) {
    const isConflict = error.code === "23505" || error.code === "409";
    const normalizedEmail = member.email?.trim().toLowerCase();

    if (isConflict && normalizedEmail) {
      const { data: existingMember, error: existingMemberError } = await supabase.from("members").select("*").eq("email", normalizedEmail).maybeSingle();

      if (existingMemberError) {
        throw existingMemberError;
      }

      // On ne complète qu'une demande en attente (ROADMAP SEC-03) :
      // un membre déjà autorisé n'est jamais écrasé par une création.
      const pendingMember = existingMember ? mapMemberFromDb(existingMember as DbMember) : null;
      if (pendingMember && !pendingMember.isAllowed) {
        const { data: updatedData, error: updateError } = await supabase.from("members").update(dbPayload).eq("id", pendingMember.id).select().single();

        if (updateError) {
          throw updateError;
        }

        return mapMemberFromDb(updatedData as DbMember);
      }
    }

    throw error;
  }

  return mapMemberFromDb(data as DbMember);
};

export const updateMember = async (id: string, updates: Partial<Omit<Member, "id" | "createdAt" | "updatedAt">>): Promise<Member> => {
  const dbPayload = mapMemberToDb(updates);
  const { data, error } = await supabase.from("members").update(dbPayload).eq("id", id).select().single();

  if (error) throw error;
  return mapMemberFromDb(data as DbMember);
};

/**
 * Supprime une ligne et vérifie qu'elle l'est vraiment : sous RLS, une suppression refusée
 * ne supprime rien sans lever d'erreur (AUDIT M12).
 */
const deleteRowOrThrow = async (
  table: "members" | "owner_contribution_schedules" | "public_page_images" | "feedback_messages",
  id: string,
  notDeletedMessage: string
): Promise<void> => {
  const { data: deletedRows, error } = await supabase.from(table).delete().eq("id", id).select("id");

  if (error) throw error;
  if (!deletedRows || deletedRows.length === 0) throw new Error(notDeletedMessage);
};

export const deleteMember = (id: string): Promise<void> => deleteRowOrThrow("members", id, SERVICE_ERROR_MESSAGES.memberNotDeleted);

// ------------------------------------------------------------
// Rental CRUD
// ------------------------------------------------------------

export const createRental = async (rental: Omit<Rental, "id" | "createdAt" | "updatedAt">): Promise<Rental> => {
  const dbPayload = mapRentalToDb(rental);
  const { data, error } = await supabase.from("rentals").insert(dbPayload).select().single();

  if (error) throw error;

  const created = mapRentalFromDb(data as DbRental);
  if (!isLocalEnv()) {
    void notifyNewRental(created);
    void notifyEmailNewRental(created);
  }
  return created;
};

export const updateRental = async (
  id: string,
  updates: Partial<Omit<Rental, "id" | "createdAt" | "updatedAt">>,
  previousStatus?: RentalStatus
): Promise<Rental> => {
  const dbPayload = mapRentalToDb(updates);
  // ROADMAP DATA-03 : si le statut change, on ne met à jour que si la base a encore
  // le statut connu par l'appelant (évite d'écraser une action concurrente et
  // d'envoyer des notifications en double).
  const isStatusTransition = updates.status !== undefined && previousStatus !== undefined && updates.status !== previousStatus;
  let query = supabase.from("rentals").update(dbPayload).eq("id", id);
  if (isStatusTransition) {
    query = query.eq("status", previousStatus);
  }
  const { data, error } = await query.select().maybeSingle();

  if (error) throw error;
  if (!data) {
    throw new Error(isStatusTransition ? SERVICE_ERROR_MESSAGES.rentalStatusConflict : SERVICE_ERROR_MESSAGES.rentalNotUpdated);
  }

  const updated = mapRentalFromDb(data as DbRental);

  // Vérification stricte : le statut doit être fourni ET différent du statut précédent
  if (updates.status !== undefined && updates.status !== previousStatus) {
    if (updates.status === "completed") {
      if (!isLocalEnv()) {
        void notifyCompleted(updated);
        void notifyEmailCompleted(updated);
      }
    } else {
      if (!isLocalEnv()) {
        void notifyStatusChange(updated, previousStatus);
        void notifyEmailStatusChange(updated, previousStatus);
      }
    }
  }

  return updated;
};

export const deleteRental = async (id: string): Promise<void> => {
  const { data: existingData, error: fetchError } = await supabase.from("rentals").select("*").eq("id", id).single();

  if (fetchError) throw fetchError;

  // Sous RLS, une suppression refusée ne lève pas d'erreur : elle ne supprime rien.
  // On demande la ligne supprimée pour ne pas annoncer (ni notifier) une suppression fictive.
  const { data: deletedRows, error } = await supabase.from("rentals").delete().eq("id", id).select("id");

  if (error) throw error;
  if (!deletedRows || deletedRows.length === 0) {
    throw new Error(SERVICE_ERROR_MESSAGES.rentalNotDeleted);
  }

  const deletedRental = mapRentalFromDb(existingData as DbRental);
  if (!isLocalEnv()) {
    void notifyDeletedRental(deletedRental);
    void notifyEmailDeletedRental(deletedRental);
  }
};

// ------------------------------------------------------------
// Financial CRUD
// ------------------------------------------------------------

export const createFinancialTransaction = async (input: FinancialTransactionInput): Promise<FinancialTransaction> => {
  const dbPayload = mapFinancialTransactionToDb({
    ...input,
    source: "manual",
  });
  const { data, error } = await supabase.from("financial_transactions").insert(dbPayload).select().single();

  if (error) throw error;
  return mapFinancialTransactionFromDb(data as DbFinancialTransaction);
};

export const updateFinancialTransaction = async (
  id: string,
  updates: Partial<Omit<FinancialTransactionInput, "recordedByMemberId">>
): Promise<FinancialTransaction> => {
  const dbPayload = mapFinancialTransactionToDb(updates);
  const { data, error } = await supabase
    .from("financial_transactions")
    .update(dbPayload)
    .eq("id", id)
    .eq("source", "manual")
    .is("rental_id", null)
    .is("voided_at", null)
    .select()
    .single();

  if (error) throw error;
  return mapFinancialTransactionFromDb(data as DbFinancialTransaction);
};

export const archiveFinancialTransaction = async (id: string): Promise<void> => {
  const { error } = await supabase
    .from("financial_transactions")
    .update(mapFinancialTransactionToDb({ voidedAt: new Date().toISOString() }))
    .eq("id", id)
    .eq("source", "manual")
    .is("rental_id", null)
    .is("voided_at", null)
    .select("id")
    .single();

  if (error) throw error;
};

export const createFinancialCategory = async (type: FinancialTransactionType, name: string, createdByMemberId: string): Promise<FinancialCategory> => {
  const { data, error } = await supabase
    .from("financial_categories")
    .insert(mapFinancialCategoryToDb({ type, name: name.trim(), createdByMemberId }))
    .select()
    .single();

  if (error) throw error;
  return mapFinancialCategoryFromDb(data as DbFinancialCategory);
};

export const updateFinancialCategory = async (id: string, name: string): Promise<FinancialCategory> => {
  const { data, error } = await supabase.from("financial_categories").update({ name: name.trim() }).eq("id", id).select().single();

  if (error) throw error;
  return mapFinancialCategoryFromDb(data as DbFinancialCategory);
};

export const setFinancialCategoryActive = async (id: string, isActive: boolean): Promise<FinancialCategory> => {
  const { data, error } = await supabase.from("financial_categories").update({ is_active: isActive }).eq("id", id).select().single();

  if (error) throw error;
  return mapFinancialCategoryFromDb(data as DbFinancialCategory);
};

export const createOwnerContributionSchedule = async (input: OwnerContributionScheduleInput): Promise<OwnerContributionSchedule> => {
  const dbPayload = mapOwnerContributionScheduleToDb({
    ...input,
    isActive: true,
  });
  const { data, error } = await supabase.from("owner_contribution_schedules").insert(dbPayload).select().single();

  if (error) throw error;
  return mapOwnerContributionScheduleFromDb(data as DbOwnerContributionSchedule);
};

export const updateOwnerContributionSchedule = async (
  id: string,
  input: Omit<OwnerContributionScheduleInput, "createdByMemberId">
): Promise<OwnerContributionSchedule> => {
  const dbPayload = mapOwnerContributionScheduleToDb(input);
  const { data, error } = await supabase.from("owner_contribution_schedules").update(dbPayload).eq("id", id).select().single();

  if (error) throw error;
  return mapOwnerContributionScheduleFromDb(data as DbOwnerContributionSchedule);
};

export const deleteOwnerContributionSchedule = (id: string): Promise<void> =>
  deleteRowOrThrow("owner_contribution_schedules", id, SERVICE_ERROR_MESSAGES.contributionScheduleNotDeleted);

export const setOwnerContributionScheduleActive = async (id: string, isActive: boolean): Promise<OwnerContributionSchedule> => {
  const { data, error } = await supabase.from("owner_contribution_schedules").update({ is_active: isActive }).eq("id", id).select().single();

  if (error) throw error;
  return mapOwnerContributionScheduleFromDb(data as DbOwnerContributionSchedule);
};

// ------------------------------------------------------------
// Public page CRUD
// ------------------------------------------------------------

export const updatePublicPageContent = async (
  updates: Partial<Pick<PublicPageContent, "title" | "subtitle" | "description" | "practicalInfo">>
): Promise<PublicPageContent> => {
  const { data, error } = await supabase.from("public_page").update(mapPublicPageToDb(updates)).eq("id", 1).select().single();

  if (error) throw error;
  return mapPublicPageFromDb(data as DbPublicPage);
};

// Extension du fichier stocké déduite du type MIME (et non du nom choisi par l'utilisateur).
const IMAGE_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export const uploadPublicPageImage = async (file: File, caption?: string): Promise<PublicPageImage> => {
  const ext = IMAGE_EXTENSIONS[file.type];
  if (!ext) throw new Error("Format d'image non supporté. Utilisez JPEG, PNG, WebP ou GIF.");
  const path = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}.${ext}`;

  const { error: uploadError } = await supabase.storage.from("public-page-images").upload(path, file, {
    upsert: false,
    contentType: file.type,
  });

  if (uploadError) throw uploadError;

  const { data: lastImg } = await supabase.from("public_page_images").select("position").order("position", { ascending: false }).limit(1).maybeSingle();

  const nextPosition = (lastImg?.position ?? -1) + 1;

  const { data, error: dbError } = await supabase
    .from("public_page_images")
    .insert(mapPublicPageImageToDb({ storagePath: path, caption, position: nextPosition }))
    .select()
    .single();

  if (dbError) {
    await supabase.storage.from("public-page-images").remove([path]);
    throw dbError;
  }

  return mapPublicPageImageFromDb(data as DbPublicPageImage, getPublicPageImageUrl);
};

export const deletePublicPageImage = async (image: PublicPageImage): Promise<void> => {
  // Le fichier n'est retiré qu'une fois la ligne vraiment supprimée.
  await deleteRowOrThrow("public_page_images", image.id, SERVICE_ERROR_MESSAGES.publicPageImageNotDeleted);

  const { error: storageError } = await supabase.storage.from("public-page-images").remove([image.storagePath]);

  if (storageError) {
    logger.error("Échec suppression image du storage:", storageError);
  }
};

// ------------------------------------------------------------
// Suggestion CRUD
// ------------------------------------------------------------

export const createSuggestionMessage = async (message: Omit<SuggestionMessage, "id" | "createdAt" | "updatedAt">): Promise<SuggestionMessage> => {
  const dbPayload = mapSuggestionMessageToDb(message);
  const { data, error } = await supabase.from("feedback_messages").insert(dbPayload).select().single();

  if (error) throw error;
  const created = mapSuggestionMessageFromDb(data as DbFeedbackMessage);
  // ROADMAP NOTIF-03 : push + email à tous les membres, sans bloquer la publication.
  void notifySuggestionPosted(created);
  return created;
};

export const updateSuggestionMessage = async (id: string, body: string): Promise<SuggestionMessage> => {
  const { data, error } = await supabase.from("feedback_messages").update({ body }).eq("id", id).select().single();

  if (error) throw error;
  return mapSuggestionMessageFromDb(data as DbFeedbackMessage);
};

export const deleteSuggestionMessage = (id: string): Promise<void> => deleteRowOrThrow("feedback_messages", id, SERVICE_ERROR_MESSAGES.suggestionNotDeleted);

/**
 * Vote sur un message ou une réponse.
 * - Pas de vote existant → insertion
 * - Vote existant avec la même valeur → suppression (on retire le vote)
 * - Vote existant avec une valeur différente → mise à jour
 */
export const setSuggestionVote = async (messageId: string, memberId: string, value: 1 | -1): Promise<SuggestionVote | null> => {
  const { data: existing, error: fetchError } = await supabase
    .from("feedback_votes")
    .select("*")
    .eq("message_id", messageId)
    .eq("member_id", memberId)
    .maybeSingle();

  if (fetchError) throw fetchError;

  if (!existing) {
    const { data, error } = await supabase.from("feedback_votes").insert({ message_id: messageId, member_id: memberId, value }).select().single();

    if (error) throw error;
    return mapSuggestionVoteFromDb(data as DbFeedbackVote);
  }

  if (existing.value === value) {
    const { error } = await supabase.from("feedback_votes").delete().eq("id", existing.id);
    if (error) throw error;
    return null;
  }

  const { data, error } = await supabase.from("feedback_votes").update({ value }).eq("id", existing.id).select().single();

  if (error) throw error;
  return mapSuggestionVoteFromDb(data as DbFeedbackVote);
};
