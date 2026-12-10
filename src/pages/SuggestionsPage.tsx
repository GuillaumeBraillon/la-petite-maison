import { useEffect, useState, useCallback, useRef } from "react";
import type { SuggestionCategory, SuggestionMessage } from "../types";
import { useAppDataContext } from "../contexts/AppDataContext";
import { getPermissions } from "../services/permissions";
import { fetchSuggestionMessages, fetchSuggestionVotes } from "../services/api";
import { createSuggestionMessage, updateSuggestionMessage, deleteSuggestionMessage, setSuggestionVote } from "../services/apiCrud";
import { TOAST_MESSAGES } from "../services/messageCatalog";
import { SUGGESTION_CATEGORY_DESCRIPTION_MAP, SUGGESTION_CATEGORY_LIST } from "../services/suggestionCategories";
import { Plus } from "lucide-react";
import { SuggestionNewTopicForm } from "../components/suggestions/SuggestionNewTopicForm";
import { SuggestionCategoryFilter } from "../components/suggestions/SuggestionCategoryFilter";
import { Button } from "../components/ui/Button";
import { SuggestionMessageList } from "../components/suggestions/SuggestionMessageList";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { useError } from "../contexts/ErrorContext";
import { useToast } from "../contexts/ToastContext";

const messageCountFor = (messages: SuggestionMessage[], category: SuggestionCategory): number =>
  messages.filter((message) => message.category === category).length;

export const SuggestionsPage = () => {
  const { members, currentMember: contextMember } = useAppDataContext();
  const currentMember = contextMember ?? undefined;
  const [messages, setMessages] = useState<SuggestionMessage[]>([]);
  const [votes, setVotes] = useState<Awaited<ReturnType<typeof fetchSuggestionVotes>>>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<SuggestionCategory | "all">("all");
  const [posting, setPosting] = useState(false);
  const [messageToDelete, setMessageToDelete] = useState<SuggestionMessage | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [isEditingMessage, setIsEditingMessage] = useState(false);
  const [isNewTopicFormOpen, setIsNewTopicFormOpen] = useState(false);
  const pendingVotesRef = useRef(new Set<string>());
  const { setError } = useError();
  const { showToast } = useToast();

  const permissions = getPermissions(currentMember ?? null);
  // Un seul formulaire ouvert à la fois : pas de nouvelle idée pendant la modification d'un message.
  const canStartTopic = permissions.createSuggestions && !isEditingMessage;

  const loadData = useCallback(async () => {
    try {
      const [messagesData, votesData] = await Promise.all([fetchSuggestionMessages(), fetchSuggestionVotes()]);
      setMessages(messagesData);
      setVotes(votesData);
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : "Une erreur est survenue.",
        context: "Chargement des suggestions",
      });
    } finally {
      setLoading(false);
    }
  }, [setError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredMessages = categoryFilter === "all" ? messages : messages.filter((m) => m.category === categoryFilter);
  const orderedCategories = [...SUGGESTION_CATEGORY_LIST].sort((firstCategory, secondCategory) => {
    const countDifference = messageCountFor(messages, secondCategory) - messageCountFor(messages, firstCategory);
    if (countDifference !== 0) return countDifference;
    if (firstCategory === "local") return -1;
    if (secondCategory === "local") return 1;
    return 0;
  });

  // Les handlers d'écriture résolvent `true` en cas de succès : le formulaire ne vide
  // la saisie qu'à ce moment-là (ROADMAP FE-05).
  const handleCreate = async (category: SuggestionCategory, body: string): Promise<boolean> => {
    if (!currentMember) return false;
    try {
      setPosting(true);
      await createSuggestionMessage({ authorId: currentMember.id, category, body });
      await loadData();
      setIsNewTopicFormOpen(false);
      // Le filtre en cours montre-t-il la nouvelle idée ? Sinon, on affiche sa catégorie.
      if (categoryFilter !== "all" && categoryFilter !== category) setCategoryFilter(category);
      showToast({ variant: "success", ...TOAST_MESSAGES.suggestion.created });
      return true;
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : "Une erreur est survenue.",
        context: "Publication du message",
      });
      return false;
    } finally {
      setPosting(false);
    }
  };

  const handleReply = async (parentId: string, body: string): Promise<boolean> => {
    if (!currentMember) return false;
    const parent = messages.find((m) => m.id === parentId);
    if (!parent) return false;
    try {
      await createSuggestionMessage({ authorId: currentMember.id, category: parent.category, body, parentId });
      await loadData();
      showToast({ variant: "success", ...TOAST_MESSAGES.suggestion.created });
      return true;
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : "Une erreur est survenue.",
        context: "Réponse au message",
      });
      return false;
    }
  };

  const handleSaveEdit = async (messageId: string, body: string): Promise<boolean> => {
    try {
      await updateSuggestionMessage(messageId, body);
      await loadData();
      showToast({ variant: "success", ...TOAST_MESSAGES.suggestion.updated });
      return true;
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : "Une erreur est survenue.",
        context: "Modification du message",
      });
      return false;
    }
  };

  const confirmDelete = async () => {
    if (!messageToDelete || deleting) return;
    try {
      setDeleting(true);
      await deleteSuggestionMessage(messageToDelete.id);
      await loadData();
      setMessageToDelete(null);
      showToast({ variant: "success", ...TOAST_MESSAGES.suggestion.deleted });
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : "Une erreur est survenue.",
        context: "Suppression du message",
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleVote = async (messageId: string) => {
    if (!currentMember) return;
    // Un double clic lancerait deux « lire puis écrire » concurrents (ROADMAP DATA-06).
    if (pendingVotesRef.current.has(messageId)) return;
    pendingVotesRef.current.add(messageId);
    try {
      await setSuggestionVote(messageId, currentMember.id, 1);
      await loadData();
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : "Une erreur est survenue.",
        context: "Vote",
      });
    } finally {
      pendingVotesRef.current.delete(messageId);
    }
  };

  const handleEditingChange = (isEditing: boolean) => {
    setIsEditingMessage(isEditing);
    if (isEditing) setIsNewTopicFormOpen(false);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Suggestions</h1>
          <p className="text-sm text-gray-500 mt-1">Les idées de chacun pour faire vivre la maison.</p>
        </div>
        {canStartTopic && !isNewTopicFormOpen && (
          <Button size="lg" onClick={() => setIsNewTopicFormOpen(true)} className="w-full sm:w-auto">
            <Plus size={18} aria-hidden="true" />
            Proposer une idée
          </Button>
        )}
      </div>

      {canStartTopic && isNewTopicFormOpen && (
        <SuggestionNewTopicForm
          initialCategory={categoryFilter === "all" ? null : categoryFilter}
          submitting={posting}
          onSubmit={handleCreate}
          onCancel={() => setIsNewTopicFormOpen(false)}
        />
      )}

      <SuggestionCategoryFilter
        value={categoryFilter}
        categories={orderedCategories}
        countFor={(category) => messageCountFor(messages, category)}
        totalCount={messages.length}
        onChange={setCategoryFilter}
      />

      {categoryFilter !== "all" && <p className="-mt-2 px-1 text-xs leading-relaxed text-gray-500">{SUGGESTION_CATEGORY_DESCRIPTION_MAP[categoryFilter]}</p>}

      {loading ? (
        <p className="text-sm text-gray-500 text-center py-8">Chargement...</p>
      ) : filteredMessages.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-gray-300 px-4 py-8 text-center">
          <p className="text-sm text-gray-500">Aucune idée ici pour l&apos;instant.</p>
          {canStartTopic && !isNewTopicFormOpen && (
            <Button variant="secondary" onClick={() => setIsNewTopicFormOpen(true)}>
              <Plus size={16} aria-hidden="true" />
              Proposer la première idée
            </Button>
          )}
        </div>
      ) : (
        <SuggestionMessageList
          messages={filteredMessages}
          votes={votes}
          members={members}
          currentMember={currentMember}
          canVote={permissions.viewSuggestions}
          canPost={permissions.createSuggestions}
          isAdmin={currentMember?.role === "admin"}
          showCategory={categoryFilter === "all"}
          onEditingChange={handleEditingChange}
          onVote={(messageId) => void handleVote(messageId)}
          onSaveEdit={handleSaveEdit}
          onDelete={setMessageToDelete}
          onReply={handleReply}
        />
      )}

      <ConfirmDialog
        isOpen={messageToDelete !== null}
        title="Confirmer la suppression"
        message="Supprimer ce message ? Les réponses associées seront également supprimées."
        confirmLabel="Supprimer"
        cancelLabel="Annuler"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setMessageToDelete(null)}
        loading={deleting}
      />
    </div>
  );
};
