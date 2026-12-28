import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { replaceProtectedModelLinks } from "@/lib/protected-model-downloads";
import { parseRichTextInline, type RichTextInline } from "@/lib/rich-text-document";
import { forumIndexPath, forumPageNumber } from "@/lib/forum-rules";
import type { Locale } from "@/lib/dictionaries";
import { buildAvailableLanguageAlternates, buildMetadataTitle, buildPageMetadata } from "@/lib/seo";

export function generateForumIndexMetadata(locale: Locale, rawPage?: string): Metadata {
  const page = forumPageNumber(rawPage);
  const pageTitle = locale === "en" ? "AI Community" : "AI社区";
  const suffix = locale === "en" ? ` – Page ${page}` : ` · 第 ${page} 页`;
  return buildPageMetadata({
    title: buildMetadataTitle({ pageTitle: page > 1 ? pageTitle + suffix : pageTitle }),
    description: locale === "en"
      ? "Ask questions, share practical AI workflows, and exchange experience with the ENHE AI community. Browse discussions about AI tools, content creation, and everyday use."
      : "在 ENHE 的 AI社区提问、交流工具使用经验，分享实用工作流和创作成果。从日常办公到内容创作，与社区成员一起讨论 AI 的实际用法。",
    path: forumIndexPath(page),
    localeKey: locale,
    locale: locale === "en" ? "en_US" : "zh_CN",
  });
}

function forumDescriptionText(parts: RichTextInline[]): string {
  return parts.map((part) => {
    if (part.type === "media") return " ";
    if ("children" in part) return forumDescriptionText(part.children);
    return part.text;
  }).join("");
}

export async function generateForumPostMetadata(locale: Locale, postId: string): Promise<Metadata> {
  const post = process.env.DATABASE_URL?.trim()
    ? await prisma.forumPost.findFirst({
      where: { id: postId, status: "approved" },
      select: { title: true, content: true, isMemberOnly: true },
    })
    : null;
  const path = `/forum/${encodeURIComponent(postId)}`;

  if (!post) {
    return {
      title: locale === "en" ? "Discussion unavailable | ENHE AI" : "话题暂不可用 | ENHE AI",
      robots: { index: false, follow: true },
    };
  }

  if (post.isMemberOnly) {
    return {
      title: locale === "en" ? "VIP topic | ENHE AI" : "VIP 专享话题 | ENHE AI",
      robots: { index: false, follow: true },
    };
  }

  const excerpt = forumDescriptionText(parseRichTextInline(replaceProtectedModelLinks(post.content).slice(0, 2048)))
    .replace(/https?:\/\/[^\s]+/gi, " ")
    .replace(/\s+/g, " ").trim();
  // Keep short answers intact. Longer excerpts can also appear word-for-word in news articles.
  const description = !excerpt || excerpt.length > 100 ? `社区讨论「${post.title}」 ${excerpt}` : excerpt;

  // Both routes show the same original post; the English shell is not a translation.
  return {
    ...buildPageMetadata({
      title: buildMetadataTitle({ pageTitle: post.title }),
      description,
      path,
      localeKey: "zh",
      locale: "zh_CN",
      languageAlternates: buildAvailableLanguageAlternates(path, ["zh"]),
    }),
    robots: { index: locale === "zh", follow: true },
  };
}

export function generateForumNewPostMetadata(locale: Locale): Metadata {
  return {
    ...buildPageMetadata({
      title: buildMetadataTitle({ pageTitle: locale === "en" ? "Start a discussion" : "发布新话题" }),
      description: locale === "en" ? "Start a discussion in the ENHE AI Community." : "在 ENHE 的 AI社区发布新话题，提问或分享使用经验。",
      path: "/forum/new",
      localeKey: locale,
      locale: locale === "en" ? "en_US" : "zh_CN",
      languageAlternates: {},
    }),
    robots: { index: false, follow: true },
  };
}
