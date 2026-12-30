import { readdir } from "node:fs/promises";
import path from "node:path";
import { PublicSiteChrome } from "@/components/public-site-chrome";
import { Container } from "@/components/ui";
import { LetterEditor } from "@/components/words-2027/editor";
import { getCurrentUser } from "@/lib/auth";
import type { Locale } from "@/lib/dictionaries";
import { buildLocalePath, buildPageMetadata } from "@/lib/seo";
import { songOptions } from "@/lib/words-2027/letter";
import { hasFreeAccess } from "@/lib/words-2027/orders";
import { wordsPath, wordsPrice } from "@/lib/words-2027/product";

export type WordsEditorPageProps = {
  searchParams: Promise<{ orderId?: string | string[]; resume?: string | string[] }>;
};

export function wordsEditorMetadata(locale: Locale) {
  const english = locale === "en";
  return buildPageMetadata({
    title: english ? "AI Words for You · A 2027 Photo Letter | ENHE AI" : "AI 想对你说 · 2027 年想对 TA 说的话 | 恩禾 ENHE AI",
    description: english
      ? `Turn 15 photos, 10 messages and a song into a 2027 photo letter. Preview for free. Share links cost CNY ${wordsPrice} each and are free for members.`
      : `选 15 张照片和一首歌，写 10 句心里话，让 TA 撕开电影票看见你们的回忆。免费预览，网站会员免费生成分享链接，非会员每份 ${wordsPrice} 元。`,
    path: wordsPath,
    locale: english ? "en_US" : "zh_CN",
  });
}

export async function renderWordsEditorPage(locale: Locale, { searchParams }: WordsEditorPageProps) {
  const [params, user, files] = await Promise.all([
    searchParams, getCurrentUser().catch(() => null),
    readdir(path.join(process.cwd(), "public/words-2027/music")).catch(() => [] as string[]),
  ]);
  const orderId = typeof params.orderId === "string" ? params.orderId : undefined;
  const resume = params.resume === "1";
  const freeAccess = user && !orderId ? await hasFreeAccess(user.id).catch(() => false) : false;
  const query = new URLSearchParams();
  if (orderId) query.set("orderId", orderId);
  if (resume) query.set("resume", "1");
  const suffix = query.size ? "?" + query.toString() : "";
  const languageHrefs = { zh: wordsPath + suffix, en: buildLocalePath(wordsPath, "en") + suffix };
  return (
    <PublicSiteChrome forceLocale={locale} languageHrefs={languageHrefs} showFooterMascot={false}>
      <Container className="py-8 sm:py-12">
        <LetterEditor key={orderId || (resume ? "resume" : "draft")}
          owner={user?.id} songs={songOptions(files)} orderId={orderId}
          english={locale === "en"} freeAccess={freeAccess} resume={resume} />
      </Container>
    </PublicSiteChrome>
  );
}
