import { Fragment, type ReactNode } from "react";
import Image from "next/image";
import type { ForumMediaAttachment } from "@/components/forum/forum-media-display";
import { ForumVipLink } from "@/components/forum/forum-vip-download";
import { MemberDownloadBadge } from "@/components/membership/membership-marks";
import { isLegacyForumDownload, isProtectedModelLink } from "@/lib/forum-links";
import { EmojiText } from "@/components/emoji-text";
import { resolveRichTextMediaSrc } from "@/lib/rich-text-media";
import { parseRichTextBlocks, parseRichTextInline, type RichTextInline } from "@/lib/rich-text-document";

function VipDownloadLabel({ locale, children }: { locale: "zh" | "en"; children?: ReactNode }) {
  return <span className="forum-vip-link-label">
    {children ?? (locale === "en" ? "Download" : "下载")}<MemberDownloadBadge locale={locale} inline />
  </span>;
}

function linkText(parts: RichTextInline[]): string {
  return parts.map(part => "text" in part ? part.text : "children" in part ? linkText(part.children) : "").join("");
}

function previewText(text: string, locale: "zh" | "en", insideLink = false) {
  return text.split("\uFFFC").map((part, index) => [
    index === 0 ? null : insideLink ? "VIP" : <ForumVipLink key={index} locale={locale}><VipDownloadLabel locale={locale} /></ForumVipLink>,
    <EmojiText key={`text-${index}`} text={part} />,
  ]);
}

type InlineProps = { mediaById: Map<string, ForumMediaAttachment>; locale: "zh" | "en"; vipPreview?: boolean; vipTopic?: boolean };

function InlineText({ text, ...options }: InlineProps & { text: string }) {
  const { locale, vipPreview } = options;
  const render = (parts: RichTextInline[], insideLink = false): ReactNode => parts.map((part, index) => {
    if (part.type === "text" || part.type === "code") {
      const value = vipPreview ? previewText(part.text, locale, insideLink) : <EmojiText text={part.text} />;
      return part.type === "code" ? <code key={index}>{value}</code> : <Fragment key={index}>{value}</Fragment>;
    }
    if (part.type === "media") return <InlineMedia key={index} id={part.id} {...options} />;
    if (part.type === "bold") return <strong key={index}>{render(part.children, insideLink)}</strong>;
    if (part.type === "highlight") return <mark key={index}>{render(part.children, insideLink)}</mark>;
    if (part.type === "size") return <span key={index} style={{ fontSize: `${part.size}px` }}>{render(part.children, insideLink)}</span>;
    if (part.type === "background") return <span key={index} style={{ backgroundColor: part.color, borderRadius: 3, paddingInline: 2 }}>{render(part.children, insideLink)}</span>;
    if (part.type === "link") {
      const label = render(part.children, true);
      if (vipPreview && part.forumLink !== "public") {
        return <ForumVipLink key={index} locale={locale}><VipDownloadLabel locale={locale}>{label}</VipDownloadLabel></ForumVipLink>;
      }
      if (!part.href) return <span key={index}>{label}</span>;
      const vipDownload = isProtectedModelLink(part.href) || (options.vipTopic && (part.forumLink === "vip" ||
        (!part.forumLink && isLegacyForumDownload(part.href, linkText(part.children)))));
      return <a key={index} href={part.href} {...(/^https?:\/\//i.test(part.href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
        {vipDownload ? <VipDownloadLabel locale={locale}>{label}</VipDownloadLabel> : label}
      </a>;
    }
    return null;
  });
  return <>{render(parseRichTextInline(text))}</>;
}

function InlineMedia({ id, mediaById, locale, vipPreview }: InlineProps & { id: string }) {
  const item = mediaById.get(id);
  if (!item) return <span role="status">{locale === "en" ? "[Media unavailable]" : "[附件不可用]"}</span>;
  const url = `/api/forum/media/${encodeURIComponent(item.id)}`;
  const image = item.kind === "image"
    ? <img src={vipPreview ? url + "?preview=1" : url} alt={item.originalName || (locale === "en" ? "Topic image" : "话题图片")} loading="lazy" />
    : null;
  return <span className="forum-inline-media">
    {vipPreview
      ? <ForumVipLink locale={locale}>{image ?? (locale === "en" ? "View VIP video" : "查看 VIP 视频")}</ForumVipLink>
      : image ?? <video src={url} controls playsInline preload="metadata" aria-label={item.originalName || (locale === "en" ? "Topic video" : "话题视频")} />}
  </span>;
}

export function RichTextContent({ content, attachments = [], locale = "zh", className, allowUrlMedia = false, mediaToolId, vipPreview, vipTopic }: { content: string; attachments?: ForumMediaAttachment[]; locale?: "zh" | "en"; className?: string; allowUrlMedia?: boolean; mediaToolId?: string; vipPreview?: boolean; vipTopic?: boolean }) {
  const mediaById = new Map(attachments.map((item) => [item.id, item]));
  const options = { mediaById, locale, vipPreview, vipTopic };
  return <div className={className ?? "rich-text-content"}>
    {parseRichTextBlocks(content, allowUrlMedia).map((block, index) => {
      if (block.type === "heading") return block.level === 2 ? <h2 key={index}><InlineText text={block.text} {...options} /></h2> : <h3 key={index}><InlineText text={block.text} {...options} /></h3>;
      if (block.type === "quote") return <blockquote key={index}><InlineText text={block.text} {...options} /></blockquote>;
      if (block.type === "code") return <pre key={index}><code>{vipPreview ? previewText(block.text, locale) : block.text}</code></pre>;
      if (block.type === "table") return <div className="rich-text-table-wrapper" key={index}><table className="rich-text-table"><thead><tr>{block.rows[0].map((cell, column) => <th key={column} scope="col"><InlineText text={cell} {...options} /></th>)}</tr></thead><tbody>{block.rows.slice(1).map((row, rowIndex) => <tr key={rowIndex}>{block.rows[0].map((_, column) => <td key={column}><InlineText text={row[column] ?? ""} {...options} /></td>)}</tr>)}</tbody></table></div>;
      if (block.type === "media") return <div className="rich-text-media-block" key={index}><InlineMedia id={block.id} {...options} /></div>;
      if (block.type === "url-media") return <div className="rich-text-media-block" key={index}>
        {block.kind === "image"
          ? <Image className="h-auto w-full max-w-full rounded-xl" src={resolveRichTextMediaSrc(block.src, mediaToolId)} alt={block.label} width={1200} height={900} unoptimized />
          : <video className="w-full max-w-full rounded-xl" src={resolveRichTextMediaSrc(block.src, mediaToolId)} controls playsInline preload="metadata" aria-label={block.label || (locale === "en" ? "Product video" : "产品视频")} />}
      </div>;
      return <p key={index}><InlineText text={block.text} {...options} /></p>;
    })}
  </div>;
}
