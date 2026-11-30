import type { ReactNode } from "react";
import Image from "next/image";
import type { ForumMediaAttachment } from "@/components/forum/forum-media-display";
import { EmojiText } from "@/components/emoji-text";
import { resolveRichTextMediaSrc } from "@/lib/rich-text-media";
import { parseRichTextBlocks, parseRichTextInline, type RichTextInline } from "@/lib/rich-text-document";

function InlineText({ text, mediaById, locale }: { text: string; mediaById: Map<string, ForumMediaAttachment>; locale: "zh" | "en" }) {
  const render = (parts: RichTextInline[]): ReactNode => parts.map((part, index) => {
    if (part.type === "text") return <EmojiText key={index} text={part.text} />;
    if (part.type === "code") return <code key={index}><EmojiText text={part.text} /></code>;
    if (part.type === "media") return <InlineMedia key={index} id={part.id} mediaById={mediaById} locale={locale} />;
    if (part.type === "bold") return <strong key={index}>{render(part.children)}</strong>;
    if (part.type === "highlight") return <mark key={index}>{render(part.children)}</mark>;
    if (part.type === "size") return <span key={index} style={{ fontSize: `${part.size}px` }}>{render(part.children)}</span>;
    if (part.type === "background") return <span key={index} style={{ backgroundColor: part.color, borderRadius: 3, paddingInline: 2 }}>{render(part.children)}</span>;
    if (part.type === "link") return part.href ? <a key={index} href={part.href} {...(/^https?:\/\//i.test(part.href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{render(part.children)}</a> : <span key={index}>{render(part.children)}</span>;
    return null;
  });
  return <>{render(parseRichTextInline(text))}</>;
}

function InlineMedia({ id, mediaById, locale }: { id: string; mediaById: Map<string, ForumMediaAttachment>; locale: "zh" | "en" }) {
  const item = mediaById.get(id);
  if (!item) return <span role="status">{locale === "en" ? "[Media unavailable]" : "[附件不可用]"}</span>;
  const url = `/api/forum/media/${encodeURIComponent(item.id)}`;
  return <span className="forum-inline-media">
    {item.kind === "image"
      ? <img src={url} alt={item.originalName || (locale === "en" ? "Topic image" : "话题图片")} loading="lazy" />
      : <video src={url} controls playsInline preload="metadata" aria-label={item.originalName || (locale === "en" ? "Topic video" : "话题视频")} />}
  </span>;
}

export function RichTextContent({ content, attachments = [], locale = "zh", className, allowUrlMedia = false, mediaToolId }: { content: string; attachments?: ForumMediaAttachment[]; locale?: "zh" | "en"; className?: string; allowUrlMedia?: boolean; mediaToolId?: string }) {
  const mediaById = new Map(attachments.map((item) => [item.id, item]));
  return <div className={className ?? "rich-text-content"}>
    {parseRichTextBlocks(content, allowUrlMedia).map((block, index) => {
      if (block.type === "heading") return block.level === 2 ? <h2 key={index}><InlineText text={block.text} mediaById={mediaById} locale={locale} /></h2> : <h3 key={index}><InlineText text={block.text} mediaById={mediaById} locale={locale} /></h3>;
      if (block.type === "quote") return <blockquote key={index}><InlineText text={block.text} mediaById={mediaById} locale={locale} /></blockquote>;
      if (block.type === "code") return <pre key={index}><code>{block.text}</code></pre>;
      if (block.type === "table") return <div className="rich-text-table-wrapper" key={index}><table className="rich-text-table"><thead><tr>{block.rows[0].map((cell, column) => <th key={column} scope="col"><InlineText text={cell} mediaById={mediaById} locale={locale} /></th>)}</tr></thead><tbody>{block.rows.slice(1).map((row, rowIndex) => <tr key={rowIndex}>{block.rows[0].map((_, column) => <td key={column}><InlineText text={row[column] ?? ""} mediaById={mediaById} locale={locale} /></td>)}</tr>)}</tbody></table></div>;
      if (block.type === "media") return <div className="rich-text-media-block" key={index}><InlineMedia id={block.id} mediaById={mediaById} locale={locale} /></div>;
      if (block.type === "url-media") return <div className="rich-text-media-block" key={index}>
        {block.kind === "image"
          ? <Image className="h-auto w-full max-w-full rounded-xl" src={resolveRichTextMediaSrc(block.src, mediaToolId)} alt={block.label} width={1200} height={900} unoptimized />
          : <video className="w-full max-w-full rounded-xl" src={resolveRichTextMediaSrc(block.src, mediaToolId)} controls playsInline preload="metadata" aria-label={block.label || (locale === "en" ? "Product video" : "产品视频")} />}
      </div>;
      return <p key={index}><InlineText text={block.text} mediaById={mediaById} locale={locale} /></p>;
    })}
  </div>;
}
