/**
 * Notifications des publications dans la page Suggestions (ROADMAP NOTIF-03).
 *
 * Quand un message ou une réponse est publié, tous les membres autorisés (sauf l'auteur)
 * reçoivent un push et un email, pour faire connaître la page. Les emails respectent le
 * choix « emails désactivés » de chacun (filtré dans la fonction `send-email`).
 * Appel « fire-and-forget » depuis `apiCrud.createSuggestionMessage` : ne bloque jamais la publication.
 */

import { logger } from "./logger";
import { supabase } from "./supabaseClient";
import { invokeSendPush } from "./pushService";
import { invokeEmailSend } from "./emailService";
import { suggestionPostedTemplate } from "./emailTemplates";
import { PUSH_MESSAGES, UNKNOWN_MEMBER_NAME } from "./messageCatalog";
import { SUGGESTION_CATEGORY_LABEL_MAP } from "./suggestionCategories";
import { buildMessageExcerpt, chunkRecipients, getSuggestionRecipients } from "../utils/notificationUtils";
import { isLocalEnv } from "../utils/env";
import type { SuggestionMessage } from "../types";

const SUGGESTIONS_URL = "/?view=suggestions";

type MemberContactRow = { id: string; email: string | null; first_name: string | null; last_name: string | null; label: string | null };

export const notifySuggestionPosted = async (message: SuggestionMessage): Promise<void> => {
  // Comme pour les locations : le développement local pointe sur la base de production.
  if (isLocalEnv()) return;

  try {
    const { data, error } = await supabase.from("members").select("id, email, first_name, last_name, label").eq("is_allowed", true);
    if (error) throw error;

    const members = (data ?? []) as MemberContactRow[];
    const author = members.find((member) => member.id === message.authorId);
    const authorName = author ? `${author.first_name ?? ""} ${author.last_name ?? ""}`.trim() || author.label || UNKNOWN_MEMBER_NAME : UNKNOWN_MEMBER_NAME;
    const recipients = getSuggestionRecipients(
      members.map((member) => member.email),
      author?.email ?? null
    );
    if (recipients.length === 0) return;

    const isReply = Boolean(message.parentId);
    const excerpt = buildMessageExcerpt(message.body);
    const title = isReply ? PUSH_MESSAGES.suggestion.replyTitle : PUSH_MESSAGES.suggestion.postedTitle;
    const pushBody = PUSH_MESSAGES.suggestion.body({ authorName, excerpt });
    const emailTemplate = suggestionPostedTemplate({
      authorName,
      categoryLabel: SUGGESTION_CATEGORY_LABEL_MAP[message.category],
      excerpt,
      isReply,
    });

    for (const chunk of chunkRecipients(recipients)) {
      invokeSendPush({ memberEmails: chunk, payload: { type: "suggestion_posted", title, body: pushBody, url: SUGGESTIONS_URL } });
      invokeEmailSend({ memberEmails: chunk, ...emailTemplate });
    }
  } catch (err: unknown) {
    logger.error("[suggestionNotifications] notifySuggestionPosted:", err);
  }
};
