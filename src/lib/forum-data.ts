import { prisma } from "@/lib/db";
import { getDefaultAvatar } from "@/lib/default-avatar";
import { resolveUserAvatarSrc } from "@/lib/user-avatar";
import { userHasVip } from "@/lib/membership";
import type { ForumCategory } from "@/lib/forum-rules";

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

// Never pass an original download target to a public card, React payload or reply.
// U+FFFC stands for a gated resource, including URLs pasted in code blocks.
function previewText(text: string) {
  return text
    .replace(/\]\((?:https?:\/\/|\/(?!\/))[^\s)]*\)/giu, "](/membership)")
    .replace(/(?:https?:\/\/|www\.|pan\.(?:baidu\.com|quark\.(?:cn|com))\/|\/(?:api\/)?downloads?\/|\/api\/forum\/media\/)[^\s<>"'\x60\[\]，。；！？、（）【】]+/giu, "\uFFFC")
    .replace(/((?:提取码|解压(?:缩)?(?:密)?码|访问码|密码|passcode|password)[\s*:=：\x60【】\[\]（）"']*)[^\s*:=：\x60【】\[\]（）"'，。；]+/giu, "$1[VIP]");
}

function previewFields(item: { content: string; attachments: { id: string; kind: string; mimeType: string }[] }) {
  return {
    content: previewText(item.content),
    attachments: (item.attachments ?? []).map(({ id, kind, mimeType }) => ({ id, kind, mimeType, originalName: "" })),
  };
}

export async function hasFullForumAccess(post: { isMemberOnly: boolean }, viewerId?: string) {
  return !post.isMemberOnly || await userHasVip(viewerId);
}

export async function getForumPosts(category?: ForumCategory, locale: "zh" | "en" = "zh", viewerId?: string) {
  if (!process.env.DATABASE_URL?.trim()) return [];

  const posts = await prisma.forumPost.findMany({
    where: { status: "approved", ...(category ? { category } : {}) },
    include: {
      author: { select: { id: true, nickname: true, avatar: true } },
      likes: { where: { userId: viewerId ?? "" }, select: { id: true }, take: 1 },
      bookmarks: { where: { userId: viewerId ?? "" }, select: { id: true }, take: 1 },
      attachments: { where: { discardedAt: null }, select: attachmentDisplaySelect, orderBy: { createdAt: "asc" } },
      _count: { select: { likes: true, shares: true, bookmarks: true, replies: { where: { status: "approved", content: { not: "" } } } } },
    },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  const hasVip = posts.some((post) => post.isMemberOnly) && await userHasVip(viewerId);
  return Promise.all(posts.map(async ({ likes, bookmarks, ...post }) => {
    const vipPreview = Boolean(post.isMemberOnly && !hasVip);
    return {
      ...post,
      ...(vipPreview ? { ...previewFields(post), title: previewText(post.title).replaceAll("\uFFFC", "VIP") } : {}),
      vipPreview,
      isLiked: Boolean(likes?.length),
      isBookmarked: Boolean(bookmarks?.length),
      author: await safeAuthor(post.author, locale),
    };
  }));
}

export async function getForumPost(postId: string, locale: "zh" | "en" = "zh", viewerId?: string) {
  if (!process.env.DATABASE_URL?.trim()) return null;

  const post = await prisma.forumPost.findFirst({
    where: { id: postId, status: "approved" },
    include: {
      author: { select: { id: true, nickname: true, avatar: true } },
      likes: { where: { userId: viewerId ?? "" }, select: { id: true }, take: 1 },
      bookmarks: { where: { userId: viewerId ?? "" }, select: { id: true }, take: 1 },
      attachments: { where: { discardedAt: null }, select: attachmentDisplaySelect, orderBy: { createdAt: "asc" } },
      _count: { select: { likes: true, shares: true, bookmarks: true } },
    },
  });
  if (!post) return null;
  const vipPreview = !await hasFullForumAccess(post, viewerId);

  const replies = await prisma.forumReply.findMany({
    where: { postId, status: "approved" },
    include: {
      author: { select: { id: true, nickname: true, avatar: true } },
      likes: { where: { userId: viewerId ?? "" }, select: { id: true }, take: 1 },
      attachments: { where: { discardedAt: null }, select: attachmentDisplaySelect, orderBy: { createdAt: "asc" } },
      _count: { select: { likes: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  const safeReplies = await Promise.all(replies.map(async ({ likes, ...reply }) => ({
    ...reply,
    ...(vipPreview ? previewFields(reply) : {}),
    isLiked: Boolean(likes?.length),
    author: await safeAuthor(reply.author, locale),
  })));
  const { likes, bookmarks, ...publicPost } = post;
  return {
    ...publicPost,
    ...(vipPreview ? { ...previewFields(post), title: previewText(post.title).replaceAll("\uFFFC", "VIP") } : {}),
    vipPreview,
    isLiked: Boolean(likes?.length),
    isBookmarked: Boolean(bookmarks?.length),
    replyCount: safeReplies.filter((reply) => reply.content.trim()).length,
    author: await safeAuthor(post.author, locale),
    replies: buildForumReplyTree(safeReplies),
  };
}
