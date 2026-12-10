// ============================================================
// api.ts — READ uniquement
// Toutes les conversions passent par apiMappers.ts
// ============================================================

import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabaseClient";
import { fetchAllPages } from "./pagination";
import {
  mapMemberFromDb,
  mapRentalFromDb,
  mapFinancialCategoryFromDb,
  mapFinancialTransactionFromDb,
  mapOwnerContributionScheduleFromDb,
  mapPublicPageFromDb,
  mapPublicPageImageFromDb,
  mapSuggestionMessageFromDb,
  mapSuggestionVoteFromDb,
} from "./apiMappers";
import type {
  DbMember,
  DbRental,
  DbFinancialCategory,
  DbFinancialTransaction,
  DbOwnerContributionSchedule,
  DbPublicPage,
  DbPublicPageImage,
  DbFeedbackMessage,
  DbFeedbackVote,
} from "./dbTypes";
import type {
  Member,
  Rental,
  FinancialCategory,
  FinancialTransaction,
  OwnerContributionSchedule,
  PublicPageData,
  SuggestionMessage,
  SuggestionVote,
} from "../types";

export const fetchMembers = async (): Promise<Member[]> => {
  const { data, error } = await supabase.from("members").select("*").order("last_name", { ascending: true });

  if (error) throw error;
  return ((data as DbMember[]) ?? []).map(mapMemberFromDb);
};

export const fetchCurrentMember = async (session: Session): Promise<Member | null> => {
  const normalizedEmail = session.user.email?.trim().toLowerCase();

  const { data: byAuthUserId, error: byAuthUserIdError } = await supabase.from("members").select("*").eq("auth_user_id", session.user.id).maybeSingle();

  if (byAuthUserIdError) throw byAuthUserIdError;
  if (byAuthUserId) return mapMemberFromDb(byAuthUserId as DbMember);

  if (!normalizedEmail) return null;

  const { data: byEmail, error: byEmailError } = await supabase.from("members").select("*").ilike("email", normalizedEmail).maybeSingle();

  if (byEmailError) throw byEmailError;
  if (!byEmail) return null;
  return mapMemberFromDb(byEmail as DbMember);
};

export const fetchRentals = async (): Promise<Rental[]> => {
  const rows = await fetchAllPages<DbRental>((from, to) =>
    supabase.from("rentals").select("*").order("start_date", { ascending: true }).order("id").range(from, to)
  );
  return rows.map(mapRentalFromDb);
};

export const fetchFinancialCategories = async (): Promise<FinancialCategory[]> => {
  const { data, error } = await supabase.from("financial_categories").select("*").order("transaction_type").order("name");

  if (error) throw error;
  return ((data as DbFinancialCategory[]) ?? []).map(mapFinancialCategoryFromDb);
};

export const fetchFinancialTransactions = async (): Promise<FinancialTransaction[]> => {
  const rows = await fetchAllPages<DbFinancialTransaction>((from, to) =>
    supabase
      .from("financial_transactions")
      .select("*")
      .order("transaction_date", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to)
  );
  return rows.map(mapFinancialTransactionFromDb);
};

export const fetchOwnerContributionSchedules = async (): Promise<OwnerContributionSchedule[]> => {
  const { data, error } = await supabase.from("owner_contribution_schedules").select("*").order("start_date", { ascending: false });

  if (error) throw error;
  return ((data as DbOwnerContributionSchedule[]) ?? []).map(mapOwnerContributionScheduleFromDb);
};

/** URL publique d'une image de la page publique, à partir de son chemin de stockage. */
export const getPublicPageImageUrl = (storagePath: string): string => supabase.storage.from("public-page-images").getPublicUrl(storagePath).data.publicUrl;

export const fetchPublicPage = async (): Promise<PublicPageData> => {
  const [pageResult, imagesResult] = await Promise.all([
    supabase.from("public_page").select("*").single(),
    supabase.from("public_page_images").select("*").order("position", { ascending: true }).order("created_at", { ascending: true }),
  ]);

  if (pageResult.error) throw pageResult.error;
  if (imagesResult.error) throw imagesResult.error;

  const images = ((imagesResult.data as DbPublicPageImage[]) ?? []).map((img) => mapPublicPageImageFromDb(img, getPublicPageImageUrl));

  return {
    content: mapPublicPageFromDb(pageResult.data as DbPublicPage),
    images,
  };
};

export const fetchSuggestionMessages = async (): Promise<SuggestionMessage[]> => {
  const rows = await fetchAllPages<DbFeedbackMessage>((from, to) =>
    supabase.from("feedback_messages").select("*").order("created_at", { ascending: true }).order("id").range(from, to)
  );
  return rows.map(mapSuggestionMessageFromDb);
};

export const fetchSuggestionMessageCount = async (): Promise<number> => {
  const { count, error } = await supabase.from("feedback_messages").select("id", { count: "exact", head: true });

  if (error) throw error;
  return count ?? 0;
};

export const fetchSuggestionVotes = async (): Promise<SuggestionVote[]> => {
  const rows = await fetchAllPages<DbFeedbackVote>((from, to) => supabase.from("feedback_votes").select("*").order("id").range(from, to));
  return rows.map(mapSuggestionVoteFromDb);
};
