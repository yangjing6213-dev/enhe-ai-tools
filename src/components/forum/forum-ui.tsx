import Link from "next/link";
import Image from "next/image";
import { ForumVipDialog } from "./forum-vip-download";
import { UserAvatar } from "@/components/user-avatar";
import { HoldDeleteForm } from "@/components/hold-delete-form";
import { forumIndexPath, getForumCategoryLabel, type ForumCategory } from "@/lib/forum-rules";
import type { Locale } from "@/lib/i18n";
import { buildLocalePath } from "@/lib/seo";
import type { getForumPost, getForumPosts } from "@/lib/forum-data";
import { createForumPostAction, createForumReplyAction, deleteForumReplyAction } from "@/app/forum/actions";
import { ForumLikeButton } from "@/components/forum/forum-like-button";
import { ForumPostActions } from "@/components/forum/forum-post-actions";
import { ForumDeletePostButton } from "@/components/forum/forum-delete-post-button";
import { ForumMediaEditor } from "@/components/forum/forum-media-editor";
import { ForumMediaDisplay } from "@/components/forum/forum-media-display";
import { EmojiText } from "@/components/emoji-text";
import { ForumTopicViewTracker } from "@/components/analytics-tracker";
import { RichTextEditor } from "@/components/rich-text-editor";
import { RichTextContent } from "@/components/rich-text-content";

type ForumPosts = Awaited<ReturnType<typeof getForumPosts>>;
type ForumPostView = NonNullable<Awaited<ReturnType<typeof getForumPost>>>;

const categories: ForumCategory[] = ["question", "experience", "workflow", "showcase"];

function copy(locale: Locale) {
  return locale === "en" ? {
    title: "AI Community",
    coverAlt: "Presenter and ENHE AI logo at the multimodal AI launch",
    intro: "Ask questions, share useful workflows, and learn from the ENHE AI community.",
    newPost: "Start a discussion",
    all: "All topics",
    empty: "No discussions here yet. Start the first one.",
    signIn: "Sign in to join the discussion",
    like: "Like",
    replies: "replies",
    submitHint: "Posts appear publicly right after publishing.",
    submit: "Publish topic",
    titleLabel: "Title",
    contentLabel: "Details",
    categoryLabel: "Topic",
    contentPlaceholder: "Share enough context for others to help.",
    titlePlaceholder: "What would you like to discuss?",
    published: "Topic published.",
    replyPublished: "Reply published.",
    vipSetting: "VIP downloads (everyone can read the topic)",
    vipAccess: "Regular links are open to everyone. VIP downloads require membership.",
    postDeleted: "Topic deleted. The topic and its replies are no longer public.",
    reply: "Reply",
    replyPlaceholder: "Write a helpful reply",
    sendReply: "Publish reply",
    back: "Back to discussions",
    replyDeleted: "This reply was deleted.",
    deleteReply: "Delete reply",
    comment: "Comment",
  } : {
    title: "AI社区",
    coverAlt: "ENHE AI 多模态发布会现场，演讲者与品牌标志",
    intro: "在这里提问、分享实用工作流，与 ENHE AI 用户一起交流。",
    newPost: "发布新话题",
    all: "全部话题",
    empty: "这里还没有话题，来发布第一条吧。",
    signIn: "登录后参与交流",
    like: "喜欢",
    replies: "条回复",
    submitHint: "发布后会立即公开显示。",
    submit: "发布话题",
    titleLabel: "标题",
    contentLabel: "内容",
    categoryLabel: "话题分类",
    contentPlaceholder: "补充背景和细节，方便大家理解并回复。",
    titlePlaceholder: "你想讨论什么？",
    published: "话题已发布。",
    replyPublished: "回复已发布。",
    vipSetting: "设为 VIP 专享下载（话题可公开阅读）",
    vipAccess: "普通链接可直接访问，VIP 下载链接需开通会员。",
    postDeleted: "话题已删除，话题及回复不再公开显示。",
    reply: "回复",
    replyPlaceholder: "写下你的回复",
    sendReply: "发布回复",
    back: "返回话题列表",
    replyDeleted: "这条回复已删除。",
    deleteReply: "删除回复",
    comment: "评论",
  };
}

function pageHref(locale: Locale, path: string) {
  return buildLocalePath(path, locale);
}

export function ForumVipField({ locale, checked = false }: { locale: Locale; checked?: boolean }) {
  return (
    <label className="forum-vip-field">
      <input type="hidden" name="isMemberOnly" value="false" />
      <input type="checkbox" name="isMemberOnly" value="true" defaultChecked={checked} />
      <span>{copy(locale).vipSetting}</span>
    </label>
  );
}

function OriginalPostNote({ locale, post }: { locale: Locale; post: { title: string; content: string } }) {
  if (locale !== "en") return null;
  const sample = post.title + " " + post.content.slice(0, 400);
  const chinese = /[这们为对与还从说请个吗您]/u.test(sample) && !/[\u3040-\u30ff\uac00-\ud7a3]/u.test(sample);
  return <small className="forum-original-language">{chinese ? "Original post in Chinese" : "Original post"}</small>;
}

function dateLabel(date: Date, locale: Locale) {
  return date.toLocaleDateString(locale === "en" ? "en-US" : "zh-CN", { year: "numeric", month: "short", day: "numeric" });
}

function JoinLink({ locale, returnTo = "/forum" }: { locale: Locale; returnTo?: string }) {
  const t = copy(locale);
  return <Link className="forum-login-link" href={`${pageHref(locale, "/login")}?returnTo=${encodeURIComponent(pageHref(locale, returnTo))}`}>{t.signIn}</Link>;
}

function topicArtwork(text: string, category: string) {
  if (/本地部署|开源模型|编程|代码|开发|自动化|coding|deploy|workflow|automation/i.test(text)) return "productivity";
  if (/绘图|图像|视频|音乐|创作|配音|image|video|music|creative/i.test(text)) return "content-creation";
  if (/学习|教程|入门|课程|tutorial|learn|course/i.test(text)) return "ai-learning";
  if (/资讯|发布|趋势|新闻|release|news|trend/i.test(text)) return "ai-news";
  return category === "workflow" ? "productivity" : category === "showcase" ? "content-creation" : category === "question" ? "ai-learning" : "ai-news";
}

function TopicCover({ post, locale }: { post: ForumPosts[number]; locale: Locale }) {
  const image = post.coverAttachmentId
    ? post.attachments?.find((attachment) => attachment.id === post.coverAttachmentId && attachment.kind === "image")
    : undefined;
  const categoryLabel = getForumCategoryLabel(post.category, locale);
  const theme = topicArtwork(`${post.title} ${post.content.slice(0, 200)}`, post.category);
  return <Link className={`forum-topic-card__cover${image ? "" : " forum-topic-cover--generated"}`} href={pageHref(locale, `/forum/${post.id}`)} aria-label={`${locale === "en" ? "Open topic" : "查看话题"}: ${post.title}`}>
    {image
      ? <Image src={`/api/forum/media/${encodeURIComponent(image.id)}${post.vipPreview ? "?preview=1" : ""}`} alt={post.title} width={720} height={405} unoptimized />
      : <span className="forum-topic-cover__art" style={{ backgroundImage: `linear-gradient(0deg, rgba(7,17,42,.93), rgba(7,17,42,.15)), url("/images/home/flowing-menu/${theme}.webp")` }}>
          <span className="forum-topic-cover__category">{categoryLabel}</span>
          <span className="forum-topic-cover__title"><EmojiText text={post.title} /></span>
        </span>}
    {post.isMemberOnly ? <span className="forum-vip-badge">VIP</span> : null}
  </Link>;
}

function uninsertedAttachments(content: string, attachments: ForumPostView["attachments"]) {
  const inserted = new Set(Array.from(content.matchAll(/\[\[media[:=]([a-zA-Z0-9_-]{1,100})\]\]/gu), (match) => match[1]));
  return attachments.filter((attachment) => !inserted.has(attachment.id));
}

type ForumPagination = { page: number; totalPages: number; total: number };

function ForumPager({ locale, category, pagination }: { locale: Locale; category?: ForumCategory; pagination: ForumPagination }) {
  const { page, totalPages, total } = pagination;
  if (totalPages < 2) return null;
  const en = locale === "en";
  const previous = en ? "Previous" : "上一页";
  const next = en ? "Next" : "下一页";
  return (
    <nav className="forum-pager" aria-label={en ? "Topic pages" : "话题分页"}>
      {page > 1
        ? <Link className="forum-primary-button" rel="prev" href={pageHref(locale, forumIndexPath(page - 1, category))}>{previous}</Link>
        : <button type="button" className="forum-primary-button" disabled>{previous}</button>}
      <span>{en ? `Page ${page} of ${totalPages} · ${total} topics` : `第 ${page} / ${totalPages} 页 · 共 ${total} 条`}</span>
      {page < totalPages
        ? <Link className="forum-primary-button" rel="next" href={pageHref(locale, forumIndexPath(page + 1, category))}>{next}</Link>
        : <button type="button" className="forum-primary-button" disabled>{next}</button>}
    </nav>
  );
}

export function ForumIndexContent({ locale, posts, selectedCategory, isAuthenticated, isAdmin = false, postDeleted = false, pagination }: { locale: Locale; posts: ForumPosts; selectedCategory?: ForumCategory; isAuthenticated: boolean; isAdmin?: boolean; postDeleted?: boolean; pagination?: ForumPagination }) {
  const t = copy(locale);
  return (
    <main className="forum-page">
      <div className="forum-cover">
        <Image
          src="/images/brand/enhe-ai-conference.webp"
          unoptimized
          alt={t.coverAlt}
          fill
          priority
          sizes="(max-width: 768px) 100vw, 1120px"
          className="forum-cover-image"
        />
      </div>
      <section className="forum-heading">
        <div><p className="forum-eyebrow">ENHE AI COMMUNITY</p><h1 className="redesign-bold-copy">{t.title}</h1><p>{t.intro}</p></div>
        <Link className="forum-primary-button" href={pageHref(locale, "/forum/new")}>{t.newPost}</Link>
      </section>
      <nav className="forum-categories" aria-label={t.categoryLabel}>
        <Link className={!selectedCategory ? "is-active" : ""} href={pageHref(locale, "/forum")}>{t.all}</Link>
        {categories.map((category) => <Link className={selectedCategory === category ? "is-active" : ""} key={category} href={`${pageHref(locale, "/forum")}?category=${category}`}>{getForumCategoryLabel(category, locale)}</Link>)}
      </nav>
      {postDeleted && isAuthenticated && isAdmin ? <p className="forum-success-notice" role="status">{t.postDeleted}</p> : null}
      {posts.length ? <div className="forum-post-list">{posts.map((post) => (
        <article className="forum-post-card forum-topic-card" key={post.id}>
          <TopicCover post={post} locale={locale} />
          <OriginalPostNote locale={locale} post={post} />
          <h2><Link href={pageHref(locale, `/forum/${post.id}`)}><EmojiText text={post.title} /></Link></h2>
          <div className="forum-post-header"><div className="forum-author-line"><UserAvatar src={post.author.avatar} alt={post.author.displayName} size={32} className="forum-avatar" /><span><EmojiText text={post.author.displayName} /></span><time dateTime={post.createdAt.toISOString()}>{dateLabel(post.createdAt, locale)}</time></div><span className="forum-category-tag">{getForumCategoryLabel(post.category, locale)}</span></div>
          <div className="forum-post-meta forum-topic-meta">{!post.vipPreview && <ForumPostActions locale={locale} postId={post.id} title={post.title} replyCount={post._count.replies} shareCount={post._count.shares} likeCount={post._count.likes} isLiked={post.isLiked} isBookmarked={post.isBookmarked} isAuthenticated={isAuthenticated} replyHref={`${pageHref(locale, `/forum/${post.id}`)}#replies`} />}{isAuthenticated && isAdmin ? <><ForumDeletePostButton locale={locale} postId={post.id} /><Link className="forum-primary-button forum-topic-edit" href={"/admin/forum/" + encodeURIComponent(post.id) + "/edit"}>{locale === "en" ? "Edit topic" : "编辑话题"}</Link></> : null}</div>
        </article>
      ))}</div> : <p className="forum-empty-state">{t.empty}</p>}
      {pagination && <ForumPager locale={locale} category={selectedCategory} pagination={pagination} />}
      {!isAuthenticated ? <div className="forum-join-callout"><JoinLink locale={locale} returnTo={forumIndexPath(pagination?.page ?? 1, selectedCategory)} /></div> : null}
    </main>
  );
}

function ReplyForm({ locale, postId, parentId, label }: { locale: Locale; postId: string; parentId?: string; label?: string }) {
  const t = copy(locale);
  return (
    <details className="forum-reply-form">
      <summary className="forum-primary-button">{label ?? t.reply}</summary>
      <form action={createForumReplyAction}>
        <input type="hidden" name="postId" value={postId} />
        {parentId ? <input type="hidden" name="parentId" value={parentId} /> : null}
        <RichTextEditor name="content" locale={locale} ariaLabel={t.replyPlaceholder} emojiPicker required minLength={2} maxLength={2000} placeholder={t.replyPlaceholder} />
        <ForumMediaEditor locale={locale} allowVideo={false} />
        <button type="submit">{t.sendReply}</button>
      </form>
    </details>
  );
}

function ReplyBranch({ locale, postId, replies, isAuthenticated, currentUserId, isAdmin, vipTopic, vipPreview }: { locale: Locale; vipPreview: boolean; vipTopic: boolean; postId: string; replies: ForumPostView["replies"]; isAuthenticated: boolean; currentUserId?: string; isAdmin: boolean }) {
  const t = copy(locale);
  return <div className="forum-reply-tree">{replies.map((reply) => (
    <article className={`forum-reply-card${reply.content.trim() ? "" : " forum-reply-deleted"}`} key={reply.id}>
      <div className="forum-author-line"><UserAvatar src={reply.author.avatar} alt={reply.author.displayName} size={34} className="forum-avatar" /><span><EmojiText text={reply.author.displayName} /></span><time dateTime={reply.createdAt.toISOString()}>{dateLabel(reply.createdAt, locale)}</time></div>
      <div className="forum-reply-content">{reply.content.trim() ? <RichTextContent vipTopic={vipTopic} vipPreview={vipPreview} content={reply.content} attachments={reply.attachments ?? []} locale={locale} /> : t.replyDeleted}</div>
      {reply.content.trim() ? <>
        <ForumMediaDisplay locale={locale} vipPreview={vipPreview} attachments={uninsertedAttachments(reply.content, reply.attachments ?? [])} />
        <div className="forum-post-meta">{!vipPreview && <ForumLikeButton locale={locale} replyId={reply.id} count={reply._count.likes} isLiked={reply.isLiked} isAuthenticated={isAuthenticated} returnTo={`/forum/${postId}`} />}{isAuthenticated && !vipPreview ? <ReplyForm locale={locale} postId={postId} parentId={reply.id} /> : null}{isAuthenticated && (isAdmin || reply.author.id === currentUserId) ? <HoldDeleteForm action={deleteForumReplyAction} locale={locale} label={t.deleteReply} data-delete-kind="forum-reply"><input type="hidden" name="replyId" value={reply.id} /></HoldDeleteForm> : null}</div>
      </> : null}
      {reply.children.length ? <ReplyBranch locale={locale} vipTopic={vipTopic} vipPreview={vipPreview} postId={postId} replies={reply.children} isAuthenticated={isAuthenticated} currentUserId={currentUserId} isAdmin={isAdmin} /> : null}
    </article>
  ))}</div>;
}

export function ForumPostContent({ locale, post, isAuthenticated, currentUserId, isAdmin = false, replySubmitted }: { locale: Locale; post: ForumPostView; isAuthenticated: boolean; currentUserId?: string; isAdmin?: boolean; replySubmitted: boolean }) {
  const t = copy(locale);
  return (
    <main className="forum-page">
      <Link className="forum-back-link" href={pageHref(locale, "/forum")}><span aria-hidden="true">◀</span> {t.back}</Link>
      {replySubmitted ? <p className="forum-success-notice">{t.replyPublished}</p> : null}
      <ForumTopicViewTracker path={pageHref(locale, `/forum/${encodeURIComponent(post.id)}`)} postId={post.id} />
      {post.vipPreview && <ForumVipDialog locale={locale} postId={post.id} signedIn={isAuthenticated} />}
      <article className="forum-post-card forum-post-detail">
        <div className="forum-post-header"><div className="forum-author-line"><UserAvatar src={post.author.avatar} alt={post.author.displayName} size={44} className="forum-avatar" /><span><EmojiText text={post.author.displayName} /></span><time dateTime={post.createdAt.toISOString()}>{dateLabel(post.createdAt, locale)}</time></div><span className="forum-category-tag">{getForumCategoryLabel(post.category, locale)}</span></div>
        <OriginalPostNote locale={locale} post={post} />
        <h1><EmojiText text={post.title} />{post.isMemberOnly ? <span className="forum-category-tag forum-vip-title-tag">VIP</span> : null}</h1>
        {post.vipPreview && <p className="forum-vip-note">{t.vipAccess} <Link href={pageHref(locale, "/membership")}>{locale === "en" ? "Join VIP" : "开通 VIP"}</Link></p>}
        <RichTextContent vipTopic={post.isMemberOnly} vipPreview={post.vipPreview} className="forum-detail-content rich-text-content" content={post.content} attachments={post.attachments ?? []} locale={locale} />
        <ForumMediaDisplay locale={locale} vipPreview={post.vipPreview} attachments={uninsertedAttachments(post.content, post.attachments ?? [])} />
        <div className="forum-post-meta forum-topic-meta">{!post.vipPreview && <ForumPostActions locale={locale} postId={post.id} title={post.title} replyCount={post.replyCount} shareCount={post._count.shares} likeCount={post._count.likes} isLiked={post.isLiked} isBookmarked={post.isBookmarked} isAuthenticated={isAuthenticated} replyHref="#replies" />}{isAuthenticated && isAdmin ? <><ForumDeletePostButton locale={locale} postId={post.id} /><Link className="forum-primary-button forum-topic-edit" href={`/admin/forum/${encodeURIComponent(post.id)}/edit`}>{locale === "en" ? "Edit topic" : "编辑话题"}</Link></> : null}</div>
      </article>
      <section className="forum-replies" id="replies">
        {!post.vipPreview && <div className="forum-section-heading">{isAuthenticated ? <ReplyForm locale={locale} postId={post.id} label={t.comment} /> : <JoinLink locale={locale} />}</div>}
        {post.replies.length ? <ReplyBranch locale={locale} vipTopic={post.isMemberOnly} vipPreview={post.vipPreview} postId={post.id} replies={post.replies} isAuthenticated={isAuthenticated} currentUserId={currentUserId} isAdmin={isAdmin} /> : <p className="forum-empty-state">{locale === "en" ? "No replies yet." : "还没有回复。"}</p>}
      </section>
    </main>
  );
}

export function ForumNewPostContent({ locale, submitted, isAuthenticated, isAdmin = false }: { locale: Locale; submitted: boolean; isAuthenticated: boolean; isAdmin?: boolean }) {
  const t = copy(locale);
  return (
    <main className="forum-page forum-new-page">
      <Link className="forum-back-link" href={pageHref(locale, "/forum")}><span aria-hidden="true">◀</span> {t.back}</Link>
      <section className="forum-form-card">
        <h1>{t.newPost}</h1>
        <p>{isAdmin ? (locale === "en" ? "Links are public by default. Select “VIP download link” for members-only files." : "超链接默认公开。添加会员专享资源时，请勾选「VIP 下载链接」。") : t.submitHint}</p>
        {submitted ? <p className="forum-success-notice">{t.published}</p> : null}
        {isAuthenticated ? <form action={createForumPostAction}>
          <label><span>{t.categoryLabel}</span><span className="forum-form-select-control"><select name="category" required defaultValue="question">{categories.map((category) => <option key={category} value={category}>{getForumCategoryLabel(category, locale)}</option>)}</select></span></label>
          <label><span>{t.titleLabel}</span><input name="title" required minLength={2} maxLength={120} placeholder={t.titlePlaceholder} /></label>
          {isAdmin ? <ForumVipField locale={locale} /> : null}
          <label htmlFor="forum-post-content">{t.contentLabel}</label>
          <RichTextEditor id="forum-post-content" ariaLabel={t.contentLabel} name="content" locale={locale} forumLinks={isAdmin} required minLength={2} placeholder={t.contentPlaceholder} />
          <ForumMediaEditor locale={locale} allowVideo allowCover />
          <button className="forum-primary-button" type="submit">{t.submit}</button>
        </form> : <JoinLink locale={locale} returnTo="/forum/new" />}
      </section>
    </main>
  );
}
