import { useEffect, useRef, useState } from "react";
import { Eye, Pencil } from "lucide-react";
import { MarkdownContent } from "./MarkdownContent";
import { setHeadingLevel, type HeadingLevel } from "../../utils/markdownBlocks";
import { ViewModeToggle, type ViewModeOption } from "../ui/ViewModeToggle";

interface RichTextAreaProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  placeholder?: string;
  autoFocus?: boolean;
  /** Classes de l'aperçu, à aligner sur l'affichage final (ex. `text-sm` dans les Suggestions). */
  previewClassName?: string;
}

type FormatType = "bold" | "italic" | "list";
type EditorMode = "write" | "preview";

// Le symbole est montré pour qu'on reconnaisse les caractères ajoutés dans le texte.
const HEADING_OPTIONS: { level: 0 | HeadingLevel; label: string }[] = [
  { level: 1, label: "Grand titre (#)" },
  { level: 2, label: "Titre moyen (##)" },
  { level: 3, label: "Petit titre (###)" },
  { level: 0, label: "Texte normal" },
];

const EDITOR_MODE_OPTIONS: ViewModeOption<EditorMode>[] = [
  { value: "write", label: "Écrire", icon: <Pencil size={14} aria-hidden="true" /> },
  { value: "preview", label: "Aperçu", icon: <Eye size={14} aria-hidden="true" /> },
];

export const RichTextArea = ({ id, value, onChange, rows = 6, placeholder, autoFocus = false, previewClassName = "space-y-1" }: RichTextAreaProps) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [mode, setMode] = useState<EditorMode>("write");
  // Rien à prévisualiser (texte vide ou effacé après publication) : retour à l'écriture.
  if (mode === "preview" && !value.trim()) setMode("write");
  const isPreview = mode === "preview";

  const changeMode = (next: EditorMode) => {
    setMode(next);
    if (next === "write") requestAnimationFrame(() => ref.current?.focus());
  };

  useEffect(() => {
    if (!autoFocus || !ref.current) return;

    const animationFrame = requestAnimationFrame(() => {
      ref.current?.focus({ preventScroll: true });
      ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    });

    return () => cancelAnimationFrame(animationFrame);
  }, [autoFocus]);

  /** Applique un niveau de titre à la ligne du curseur (la sélection d'une zone de texte survit à la perte du focus). */
  const applyHeading = (level: 0 | HeadingLevel) => {
    const el = ref.current;
    if (!el) return;

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const lineEndIdx = value.indexOf("\n", start);
    const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
    const { line, oldPrefixLength, newPrefixLength } = setHeadingLevel(value.slice(lineStart, lineEnd), level);
    const delta = newPrefixLength - oldPrefixLength;
    const minCaret = lineStart + newPrefixLength;

    onChange(value.slice(0, lineStart) + line + value.slice(lineEnd));

    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(Math.max(minCaret, start + delta), Math.max(minCaret, end + delta));
    });
  };

  const applyFormatting = (type: FormatType) => {
    const el = ref.current;
    if (!el) return;

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end);

    let newValue = value;
    let newStart = start;
    let newEnd = end;

    if (type === "bold") {
      const placeholder = selected || "texte en gras";
      const replacement = `**${placeholder}**`;
      newValue = value.slice(0, start) + replacement + value.slice(end);
      newStart = selected ? start : start + 2;
      newEnd = selected ? start + replacement.length : newStart + placeholder.length;
    } else if (type === "italic") {
      const placeholder = selected || "texte en italique";
      const replacement = `*${placeholder}*`;
      newValue = value.slice(0, start) + replacement + value.slice(end);
      newStart = selected ? start : start + 1;
      newEnd = selected ? start + replacement.length : newStart + placeholder.length;
    } else if (type === "list") {
      // Toggle "- " on every selected line (or current line if no selection)
      const selStart = value.lastIndexOf("\n", start - 1) + 1;
      const selEndIdx = value.indexOf("\n", end > start ? end - 1 : end);
      const selEnd = selEndIdx === -1 ? value.length : selEndIdx;
      const block = value.slice(selStart, selEnd);
      const blockLines = block.split("\n");
      const allBulleted = blockLines.every((l) => l.startsWith("- "));
      const toggled = blockLines.map((l) => (allBulleted ? l.slice(2) : l.startsWith("- ") ? l : `- ${l}`)).join("\n");
      const delta = toggled.length - block.length;
      newValue = value.slice(0, selStart) + toggled + value.slice(selEnd);
      newStart = selStart;
      newEnd = selStart + toggled.length;
      // keep cursor near original position
      newStart = Math.min(start + (allBulleted ? -2 : 2), newEnd);
      newEnd = Math.max(newStart, end + delta);
    }

    onChange(newValue);

    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(newStart, newEnd);
    });
  };

  return (
    <div className="rounded-lg border border-gray-300 focus-within:ring-2 focus-within:ring-primary-500 focus-within:border-transparent overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1 px-2 py-1.5 bg-gray-50 border-b border-gray-200">
        <div className={isPreview ? "hidden" : "flex items-center gap-1"}>
          <span className="ml-2 text-xs text-gray-400 hidden lg:inline">Sélectionnez du texte, puis :</span>
          <select
            value=""
            aria-label="Titre : placez le curseur sur la ligne, puis choisissez une taille"
            title="Titre : placez le curseur sur la ligne, puis choisissez une taille"
            onChange={(e) => {
              if (e.target.value !== "") applyHeading(Number(e.target.value) as 0 | HeadingLevel);
            }}
            className="h-7 w-20 rounded border border-gray-300 bg-white pl-2 pr-6 text-xs font-semibold text-gray-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            <option value="" disabled>
              Titre
            </option>
            {HEADING_OPTIONS.map((option) => (
              <option key={option.level} value={option.level}>
                {option.label}
              </option>
            ))}
          </select>
          <div className="w-px h-4 bg-gray-300 mx-0.5" />
          <button
            type="button"
            title="Liste à puces — sélectionnez plusieurs lignes ou placez le curseur"
            onMouseDown={(e) => {
              e.preventDefault();
              applyFormatting("list");
            }}
            className="flex items-center justify-center whitespace-nowrap px-2 h-7 rounded text-gray-700 text-sm hover:bg-gray-200 transition-colors select-none"
          >
            • Liste
          </button>
          <div className="w-px h-4 bg-gray-300 mx-0.5" />
          <button
            type="button"
            title="Gras — sélectionnez du texte puis cliquez"
            onMouseDown={(e) => {
              e.preventDefault();
              applyFormatting("bold");
            }}
            className="flex items-center justify-center w-7 h-7 rounded text-gray-700 font-bold text-sm hover:bg-gray-200 transition-colors select-none"
          >
            G
          </button>
          <div className="w-px h-4 bg-gray-300 mx-0.5" />
          <button
            type="button"
            title="Italique — sélectionnez du texte puis cliquez"
            onMouseDown={(e) => {
              e.preventDefault();
              applyFormatting("italic");
            }}
            className="flex items-center justify-center w-7 h-7 rounded text-gray-700 italic text-sm hover:bg-gray-200 transition-colors select-none"
          >
            i
          </button>
        </div>
        {isPreview && <span className="ml-1 text-xs text-gray-500">Voici ce que verront les autres :</span>}
        <ViewModeToggle value={mode} options={EDITOR_MODE_OPTIONS} onChange={changeMode} label="Écrire ou voir l'aperçu" className="ml-auto" />
      </div>

      {isPreview && (
        <div className="min-h-32 max-h-[60vh] overflow-y-auto bg-white px-3 py-2">
          <MarkdownContent text={value} className={previewClassName} />
        </div>
      )}

      {/* Textarea */}
      <textarea
        ref={ref}
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className={[
          "block w-full px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none resize-y bg-white",
          isPreview ? "hidden" : "",
        ].join(" ")}
      />
    </div>
  );
};
