import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resolvePublicNewsArticleSlug } from "@/lib/public-content";

export async function POST(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const slugMatch = await resolvePublicNewsArticleSlug(slug);
  if (!slugMatch) return NextResponse.json({ ok: false }, { status: 404 });

  // A view changes only the counter: updated_at is also the public editorial date.
  const updatedCount = await prisma.$executeRaw`
    UPDATE news_articles SET view_count = view_count + 1
    WHERE id = ${slugMatch.id} AND status = 'published'`;
  if (!updatedCount) return NextResponse.json({ ok: false }, { status: 404 });
  return NextResponse.json({ ok: true });
}
