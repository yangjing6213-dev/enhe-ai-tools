import Link from "next/link";
import { SharedLetter } from "@/components/words-2027/shared-letter";
import { CardExperience } from "@/components/newyear-card/card-experience";
import { decodeShare } from "@/lib/newyear-card";

export const dynamic = "force-dynamic";
export const metadata = { title: "2027 年，想对你说的话 | 恩禾 ENHE AI", robots: { index: false, follow: false }, referrer: "no-referrer" as const };
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" as const };

export default async function SharePage({ searchParams }: { searchParams: Promise<{ d?: string; lang?: string }> }) {
  const { d, lang } = await searchParams;
  if (!d) return <SharedLetter english={lang === "en"} />;
  // Previously sent cards carry their original content in the query string.
  const data = decodeShare(d);
  const expired = data?.exp && data.exp < Date.now();
  return (
    <main className={data && !expired ? "" : "flex min-h-[100dvh] items-center bg-[#faf6f0] px-4 py-8"}>
      {data && !expired ? <CardExperience data={data} fullscreen /> : (
        <div className="mx-auto max-w-[420px] rounded-[28px] bg-white p-8 text-center shadow-xl">
          <p className="text-4xl">✿</p>
          <h1 className="mt-3 text-xl font-black text-[#6e5546]">{expired ? "这张贺卡链接已过期" : "贺卡链接不完整"}</h1>
          <p className="mt-2 text-sm text-[#a68b76]">你也可以给重要的人做一张 2027 年的电影票。</p>
          <Link href="/online-tools/newyear-card" className="mt-5 inline-block rounded-full bg-[#c49a6c] px-6 py-3 font-bold text-white">AI 想对你说</Link>
        </div>
      )}
    </main>
  );
}
