import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { resolvePublicNewsArticleSlug } from "@/lib/public-content";

export async function POST(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "LOGIN_REQUIRED" }, { status: 401 });

  const { slug } = await params;
  const slugMatch = await resolvePublicNewsArticleSlug(slug);
  if (!slugMatch) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  const result = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM news_articles WHERE id = ${slugMatch.id} AND status = 'published' FOR UPDATE`;
    if (!rows.length) return null;

    const { count } = await tx.newsArticleFavorite.createMany({
      data: [{ articleId: slugMatch.id, userId: user.id }],
      skipDuplicates: true,
    });
    if (!count) return { ok: true, already: true };

    await tx.$executeRaw`
      UPDATE news_articles SET favorite_count = favorite_count + 1 WHERE id = ${slugMatch.id}`;
    return { ok: true };
  });

  if (!result) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  return NextResponse.json(result);
}
