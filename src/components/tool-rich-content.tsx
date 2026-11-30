import { cn } from "@/lib/utils";
import { linkifyDownloadLinkContent } from "@/lib/tool-download-link";
import { EmojiText } from "@/components/emoji-text";
import { RichTextContent } from "@/components/rich-text-content";

const richMarkupPattern = /\\[\\*\[\]`|]|(?:^|\n)[ \t]*```|(?:^|\n)[ \t]*!(?:video)?\[[^\]]*\]\(|\*\*[\s\S]+?\*\*|\[\[(?:size=\d{2}|bg=#[a-f\d]{6})\]\]|==[\s\S]+?==|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\)|(?:^|\n)#{1,2}[ \t]+\S|(?:^|\n)>[ \t]+\S|(?:^|\n)[^\n]*\|[^\n]*\n[ \t]*\|?[ \t]*:?-{3,}/iu;

export function ToolRichContent({ content, className, tone = "primary", toolId }: {
  content: string;
  className?: string;
  tone?: "primary" | "muted";
  toolId?: string;
}) {
  if (!content.trim()) return null;
  if (richMarkupPattern.test(content)) return <RichTextContent
    content={content}
    allowUrlMedia
    mediaToolId={toolId}
    className={cn("rich-text-content enhe-authored-text break-words text-base leading-8", tone === "primary" ? "text-[#C5D0E2]" : "text-[#8F9DB2]", className)}
  />;
  return (
    <div className={cn("enhe-authored-text whitespace-pre-wrap break-words text-base leading-8", tone === "primary" ? "text-[#C5D0E2]" : "text-[#8F9DB2]", className)}>
      {linkifyDownloadLinkContent(content).map((segment, index) => segment.type === "link" ? (
        <a key={index} href={segment.href} target="_blank" rel="nofollow noopener noreferrer" className="break-all text-[var(--marketing-accent)] underline underline-offset-4">{segment.text}</a>
      ) : <EmojiText key={index} text={segment.text} />)}
    </div>
  );
}
