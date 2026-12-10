import { Fragment } from "react";
import { parseMarkdownBlocks, type HeadingLevel } from "../../utils/markdownBlocks";

interface MarkdownContentProps {
  text: string;
  className?: string;
}

// Parses **gras** and *italique* within a single line
const parseInline = (text: string, lineKey: number): React.ReactNode => {
  const parts: React.ReactNode[] = [];
  const regex = /\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|(https?:\/\/[^\s<]+)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(<Fragment key={`${lineKey}-t${i++}`}>{text.slice(lastIndex, match.index)}</Fragment>);
    }
    if (match[1] !== undefined) {
      parts.push(
        <strong key={`${lineKey}-b${i++}`} className="font-semibold text-gray-900">
          {match[1]}
        </strong>
      );
    } else if (match[2] !== undefined) {
      parts.push(<em key={`${lineKey}-i${i++}`}>{match[2]}</em>);
    } else {
      const url = match[3].replace(/[),.!?;:]+$/, "");
      parts.push(
        <a
          key={`${lineKey}-u${i++}`}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all text-primary-700 underline hover:text-primary-900"
        >
          {url}
        </a>
      );
      const trailingText = match[3].slice(url.length);
      if (trailingText) {
        parts.push(trailingText);
      }
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(<Fragment key={`${lineKey}-t${i++}`}>{text.slice(lastIndex)}</Fragment>);
  }

  return <>{parts}</>;
};

const HEADING_STYLES: Record<HeadingLevel, { tag: "h2" | "h3" | "h4"; className: string }> = {
  1: { tag: "h2", className: "text-xl font-bold text-gray-900 mt-5 mb-1 first:mt-0" },
  2: { tag: "h3", className: "text-base font-semibold text-gray-900 mt-4 mb-0.5 first:mt-0" },
  3: { tag: "h4", className: "font-semibold text-gray-800 mt-3 mb-0.5 first:mt-0" },
};

export const MarkdownContent = ({ text, className }: MarkdownContentProps) => {
  const blocks = parseMarkdownBlocks(text);

  return (
    <div className={className}>
      {blocks.map((block, bi) => {
        if (block.type === "heading") {
          const { tag: HeadingTag, className: headingClassName } = HEADING_STYLES[block.level];
          return (
            <HeadingTag key={block.key} className={headingClassName}>
              {parseInline(block.text, block.key)}
            </HeadingTag>
          );
        }
        if (block.type === "blank") {
          return <div key={block.key} className="h-1.5" />;
        }
        if (block.type === "list") {
          return (
            <ul key={`list-${bi}`} className="space-y-0.5 my-1">
              {block.items.map((item) => (
                <li key={item.key} className="flex items-start gap-2 text-gray-700 leading-relaxed">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                  <span>{parseInline(item.text, item.key)}</span>
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={block.key} className="text-gray-700 leading-relaxed">
            {parseInline(block.text, block.key)}
          </p>
        );
      })}
    </div>
  );
};
