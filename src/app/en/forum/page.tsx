import { PublicSiteChrome } from "@/components/public-site-chrome";
import { ForumIndexContent } from "@/components/forum/forum-ui";
import { getCurrentUser } from "@/lib/auth";
import { getForumPage } from "@/lib/forum-data";
import { forumCategorySchema, forumIndexPath, forumPageNumber } from "@/lib/forum-rules";
import { generateForumIndexMetadata } from "@/lib/forum-seo";
import { redirect } from "next/navigation";
import { buildLocalePath } from "@/lib/seo";

type Props = { searchParams: Promise<{ category?: string; postDeleted?: string; page?: string }> };

export async function generateMetadata({ searchParams }: Props) {
  return generateForumIndexMetadata("en", (await searchParams).page);
}

export default async function EnglishForumIndexPage({ searchParams }: Props) {
  const [{ category: rawCategory, postDeleted, page }, user] = await Promise.all([searchParams, getCurrentUser()]);
  const parsed = forumCategorySchema.safeParse(rawCategory);
  const category = parsed.success ? parsed.data : undefined;
  const { posts, ...pagination } = await getForumPage(category, "en", user?.id, page);
  const path = forumIndexPath(pagination.page, category);
  if (pagination.page !== forumPageNumber(page)) redirect(buildLocalePath(path, "en"));
  return (
    <PublicSiteChrome forceLocale="en" languageHrefs={{ zh: path, en: buildLocalePath(path, "en") }}>
      <ForumIndexContent locale="en" posts={posts} pagination={pagination} selectedCategory={category}
        isAuthenticated={Boolean(user)} isAdmin={user?.role === "admin"} postDeleted={postDeleted === "1"} />
    </PublicSiteChrome>
  );
}
