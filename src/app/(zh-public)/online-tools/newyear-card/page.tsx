import { readdir } from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";
import { PublicSiteChrome } from "@/components/public-site-chrome";
import { Container } from "@/components/ui";
import { LetterEditor } from "@/components/words-2027/editor";
import { getCurrentUser } from "@/lib/auth";
import { songOptions } from "@/lib/words-2027/letter";
import { hasFreeAccess } from "@/lib/words-2027/orders";
import { wordsPath, wordsPrice } from "@/lib/words-2027/product";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "AI 想对你说 · 2027 年想对 TA 说的话 | 恩禾 ENHE AI",
  description: `选 15 张照片和一首歌，写 10 句心里话，让 TA 撕开电影票看见你们的回忆。免费预览，网站会员免费生成分享链接，非会员每份 ${wordsPrice} 元。`,
  alternates: { canonical: wordsPath },
};

export default async function NewYearCardPage({ searchParams }: {
  searchParams: Promise<{ orderId?: string; resume?: string }>;
}) {
  const [params, user, files] = await Promise.all([
    searchParams, getCurrentUser().catch(() => null),
    readdir(path.join(process.cwd(), "public/words-2027/music")).catch(() => [] as string[]),
  ]);
  const orderId = typeof params.orderId === "string" ? params.orderId : undefined;
  const freeAccess = user && !orderId ? await hasFreeAccess(user.id).catch(() => false) : false;
  return (
    <PublicSiteChrome forceLocale="zh" showFooterMascot={false}>
      <Container className="py-8 sm:py-12">
        <LetterEditor key={orderId || (params.resume === "1" ? "resume" : "draft")}
          owner={user?.id} songs={songOptions(files)} orderId={orderId}
          freeAccess={freeAccess} resume={params.resume === "1"} />
      </Container>
    </PublicSiteChrome>
  );
}
