import { prisma } from "@/lib/db";
import { getDefaultAvatar } from "@/lib/default-avatar";
import { resolveUserAvatarSrc } from "@/lib/user-avatar";
import { userHasVip } from "@/lib/membership";
import { isLegacyForumDownload, isProtectedModelLink } from "@/lib/forum-links";
import { replaceProtectedModelLinks } from "@/lib/protected-model-downloads";
import { parseRichTextTarget } from "@/lib/rich-text-document";
import { forumPageNumber, type ForumCategory } from "@/lib/forum-rules";

export type ForumReplyTreeNode<T> = T & { children: ForumReplyTreeNode<T>[] };

const attachmentDisplaySelect = { id: true, kind: true, mimeType: true, originalName: true } as const;

export function buildForumReplyTree<T extends { id: string; parentId: string | null }>(replies: readonly T[]) {
  const nodes = new Map<string, ForumReplyTreeNode<T>>();
  for (const reply of replies) nodes.set(reply.id, { ...reply, children: [] });
  const roots: ForumReplyTreeNode<T>[] = [];
  for (const reply of replies) {
    const node = nodes.get(reply.id)!;
    if (!reply.parentId) roots.push(node);
    else nodes.get(reply.parentId)?.children.push(node);
  }
  return roots;
}

async function safeAuthor<T extends { id: string; nickname: string | null; avatar: string | null }>(author: T, locale: "zh" | "en") {
  return {
    ...author,
    displayName: author.nickname?.trim() || (locale === "en" ? "ENHE AI Member" : "ENHE AI 用户"),
    avatar: (await resolveUserAvatarSrc(author.avatar)) || getDefaultAvatar(author.nickname?.trim() || author.id),
  };
}

// Redact before creating the React payload. Index destinations across the whole
// thread so a literal copy in a reply, link label or code block stays protected.
const forumLinkPattern = /\[((?:\\.|[^\[\]\\])*)\]\(([^)\s]+)\)/gu;

function withProtectedLinks<T extends { content: string }>(item: T) {
  return { ...item, content: replaceProtectedModelLinks(item.content ?? "") };
}

function previewLink(label: string, target: string) {
  const { href, forumLink } = parseRichTextTarget(target);
  if (href && isProtectedModelLink(href)) return { href, forumLink: "public", locked: false };
  const locked = forumLink === "vip" || (!forumLink && !!href && isLegacyForumDownload(href, label));
  return { href, forumLink, locked };
}

function forumPreview(post: { title: string; content: string }, replies: { content: string }[] = []) {
  const downloads = new Set<string>();
  const topicDownloads = new Set<string>();
  for (const item of [post, ...replies]) {
    for (const [, label, target] of item.content.matchAll(forumLinkPattern)) {
      const { href, locked } = previewLink(label, target);
      if (locked && href) {
        downloads.add(href);
        if (item === post) topicDownloads.add(href);
      }
    }
  }

  const targets = [...downloads].sort((a, b) => b.length - a.length);
  function redact(text: string, privateLabel = false) {
    if (privateLabel && text.trim().startsWith("/")) return "VIP";
    return text
      .replace(/\]\(vip:[^)\s]+\)/giu, "](vip:/membership)")
      .replace(/(?:https?:\/\/|www\.|pan\.(?:baidu\.com|quark\.(?:cn|com))\/|\/)[^\s<>"'\x60\[\]，。；！？、（）【】)]+/giu, url => {
        for (const target of targets) {
          if (url.startsWith(target)) return "\uFFFC" + url.slice(target.length);
        }
        if (url.startsWith("/") && !/^\/(?:api\/)?(?:downloads?|forum\/media)\//iu.test(url)) return url;
        const href = /^(?:https?:|\/)/iu.test(url) ? url : "https://" + url;
        return privateLabel || isLegacyForumDownload(href) ? "\uFFFC" : url;
      })
      .replace(/((?:提取码|解压(?:缩)?(?:密)?码|访问码|密码|passcode|password)[\s*:=：\x60【】\[\]（）"']*)[^\s*:=：\x60【】\[\]（）"'，。；]+/giu, "$1[VIP]");
  }

  function fields(item: { content: string; attachments: { id: string; kind: string; mimeType: string }[] }) {
    let content = "";
    let cursor = 0;
    for (const match of item.content.matchAll(forumLinkPattern)) {
      const [, label, target] = match;
      const { href, forumLink, locked } = previewLink(label, target);
      if (!href && !forumLink) continue;
      content += redact(item.content.slice(cursor, match.index));
      if (!href || locked || (!forumLink && topicDownloads.has(href))) {
        const caption = label === href ? "VIP" : redact(label, true);
        content += "[" + (caption || "VIP") + "](vip:/membership)";
      } else {
        content += "[" + (label === href ? label : redact(label)) + "](public:" + href + ")";
      }
      cursor = match.index + match[0].length;
    }
    return {
      content: content + redact(item.content.slice(cursor)),
      attachments: (item.attachments ?? []).map(({ id, kind, mimeType }) => ({ id, kind, mimeType, originalName: "" })),
    };
  }
  return { fields, title: redact(post.title).replaceAll("\uFFFC", "VIP") };
}

export async function hasFullForumAccess(post: { isMemberOnly: boolean }, viewerId?: string) {
  return !post.isMemberOnly || await userHasVip(viewerId);
}

const forumPageSize = 30;

function approvedForumFilter(category?: ForumCategory) {
  return { status: "approved" as const, ...(category ? { category } : {}) };
}

export async function getForumPage(category?: ForumCategory, locale: "zh" | "en" = "zh", viewerId?: string, rawPage?: string) {
  const total = process.env.DATABASE_URL?.trim()
    ? await prisma.forumPost.count({ where: approvedForumFilter(category) })
    : 0;
  const totalPages = Math.max(1, Math.ceil(total / forumPageSize));
  const page = Math.min(forumPageNumber(rawPage), totalPages);
  const posts = total ? await getForumPosts(category, locale, viewerId, page) : [];
  return { posts, page, totalPages, total };
}

export async function getForumPosts(category?: ForumCategory, locale: "zh" | "en" = "zh", viewerId?: string, page = 1) {
  if (!process.env.DATABASE_URL?.trim()) return [];

  const posts = await prisma.forumPost.findMany({
    where: approvedForumFilter(category),
    include: {
      author: { select: { id: true, nickname: true, avatar: true } },
      likes: { where: { userId: viewerId ?? "" }, select: { id: true }, take: 1 },
      bookmarks: { where: { userId: viewerId ?? "" }, select: { id: true }, take: 1 },
      attachments: { where: { discardedAt: null }, select: attachmentDisplaySelect, orderBy: { createdAt: "asc" } },
      _count: { select: { likes: true, shares: true, bookmarks: true, replies: { where: { status: "approved", content: { not: "" } } } } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * forumPageSize,
    take: forumPageSize,
  });
  const hasVip = posts.some((post) => post.isMemberOnly) && await userHasVip(viewerId);
  return Promise.all(posts.map(async ({ likes, bookmarks, ...row }) => {
    const post = withProtectedLinks(row);
    const preview = post.isMemberOnly && !hasVip ? forumPreview(post) : null;
    return {
      ...post,
      ...(preview ? { ...preview.fields(post), title: preview.title } : {}),
      vipPreview: Boolean(preview),
      isLiked: Boolean(likes?.length),
      isBookmarked: Boolean(bookmarks?.length),
      author: await safeAuthor(post.author, locale),
    };
  }));
}

export async function getForumPost(postId: string, locale: "zh" | "en" = "zh", viewerId?: string) {
  if (!process.env.DATABASE_URL?.trim()) return null;

  const row = await prisma.forumPost.findFirst({
    where: { id: postId, status: "approved" },
    include: {
      author: { select: { id: true, nickname: true, avatar: true } },
      likes: { where: { userId: viewerId ?? "" }, select: { id: true }, take: 1 },
      bookmarks: { where: { userId: viewerId ?? "" }, select: { id: true }, take: 1 },
      attachments: { where: { discardedAt: null }, select: attachmentDisplaySelect, orderBy: { createdAt: "asc" } },
      _count: { select: { likes: true, shares: true, bookmarks: true } },
    },
  });
  if (!row) return null;
  const post = withProtectedLinks(row);
  const vipPreview = !await hasFullForumAccess(post, viewerId);

  const replyRows = await prisma.forumReply.findMany({
    where: { postId, status: "approved" },
    include: {
      author: { select: { id: true, nickname: true, avatar: true } },
      likes: { where: { userId: viewerId ?? "" }, select: { id: true }, take: 1 },
      attachments: { where: { discardedAt: null }, select: attachmentDisplaySelect, orderBy: { createdAt: "asc" } },
      _count: { select: { likes: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  const replies = replyRows.map(withProtectedLinks);
  const preview = vipPreview ? forumPreview(post, replies) : null;
  const safeReplies = await Promise.all(replies.map(async ({ likes, ...reply }) => ({
    ...reply,
    ...preview?.fields(reply),
    isLiked: Boolean(likes?.length),
    author: await safeAuthor(reply.author, locale),
  })));
  const { likes, bookmarks, ...publicPost } = post;
  return {
    ...publicPost,
    ...(preview ? { ...preview.fields(post), title: preview.title } : {}),
    vipPreview,
    isLiked: Boolean(likes?.length),
    isBookmarked: Boolean(bookmarks?.length),
    replyCount: safeReplies.filter((reply) => reply.content.trim()).length,
    author: await safeAuthor(post.author, locale),
    replies: buildForumReplyTree(safeReplies),
  };
}
