import { useState } from "react";
import { Button } from "../ui/Button";
import { RichTextArea } from "../publicPage/RichTextArea";
import type { SuggestionCategory } from "../../types";
import { SUGGESTION_CATEGORY_DESCRIPTION_MAP, SUGGESTION_CATEGORY_LABEL_MAP, SUGGESTION_CATEGORY_LIST } from "../../services/suggestionCategories";

interface SuggestionNewTopicFormProps {
  /** Catégorie déjà choisie (celle du filtre en cours), sinon `null` : il faut en choisir une. */
  initialCategory: SuggestionCategory | null;
  submitting: boolean;
  /** Résout `true` si la publication a réussi ; sinon le texte saisi est conservé (ROADMAP FE-05). */
  onSubmit: (category: SuggestionCategory, body: string) => Promise<boolean>;
  onCancel: () => void;
}

/** Formulaire « Nouvelle idée » ouvert par le bouton du haut de la page Suggestions. */
export const SuggestionNewTopicForm = ({ initialCategory, submitting, onSubmit, onCancel }: SuggestionNewTopicFormProps) => {
  const [category, setCategory] = useState<SuggestionCategory | null>(initialCategory);
  const [body, setBody] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!category || !body.trim() || submitting) return;
    const saved = await onSubmit(category, body.trim());
    if (saved) setBody("");
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      aria-labelledby="suggestion-new-topic-title"
      className="flex flex-col gap-4 rounded-xl border border-primary-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <h2 id="suggestion-new-topic-title" className="text-lg font-semibold text-gray-900">
        Nouvelle idée
      </h2>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium text-gray-700">
          1. Choisissez une catégorie <span className="text-red-500">*</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {SUGGESTION_CATEGORY_LIST.map((option) => {
            const selected = option === category;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={selected}
                onClick={() => setCategory(option)}
                className={[
                  "rounded-full border px-3 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500",
                  selected ? "border-primary-600 bg-primary-600 text-white" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50",
                ].join(" ")}
              >
                {SUGGESTION_CATEGORY_LABEL_MAP[option]}
              </button>
            );
          })}
        </div>
        {category && <p className="text-xs text-gray-500">{SUGGESTION_CATEGORY_DESCRIPTION_MAP[category]}</p>}
      </fieldset>

      <div className="flex flex-col gap-2">
        <label htmlFor="suggestion-body" className="text-sm font-medium text-gray-700">
          2. Écrivez votre idée <span className="text-red-500">*</span>
        </label>
        <RichTextArea
          id="suggestion-body"
          value={body}
          onChange={setBody}
          rows={6}
          // Catégorie à choisir d'abord : sans elle, on ne saute pas directement au texte.
          autoFocus={initialCategory !== null}
          previewClassName="text-sm"
          placeholder="Partagez une idée ou une remarque..."
        />
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>
          Annuler
        </Button>
        <Button type="submit" loading={submitting} disabled={!category || !body.trim()}>
          Publier
        </Button>
        {/* Mobile (colonne inversée) : au-dessus de « Publier » ; ordinateur : à gauche des boutons. */}
        {!category && <p className="text-xs text-gray-500 sm:order-first sm:mr-auto">Choisissez une catégorie pour pouvoir publier.</p>}
      </div>
    </form>
  );
};
