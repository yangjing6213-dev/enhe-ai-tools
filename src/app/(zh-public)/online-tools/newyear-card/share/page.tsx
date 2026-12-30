import Link from "next/link";
import { CardExperience } from "@/components/newyear-card/card-experience";
import { decodeShare } from "@/lib/newyear-card";

export const dynamic = "force-dynamic";
export const metadata = { title: "你收到一张跨年贺卡 | 恩禾 ENHE AI", robots: { index: false } };
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" as const };

export default async function SharePage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const { d } = await searchParams;
  const data = d ? decodeShare(d) : null;
  const expired = data?.exp && data.exp < Date.now();
  return (
    <main className={data && !expired ? "" : "flex min-h-[100dvh] items-center bg-[#faf6f0] px-4 py-8"}>
      {data && !expired ? <CardExperience data={data} fullscreen /> : (
        <div className="mx-auto max-w-[420px] rounded-[28px] bg-white p-8 text-center shadow-xl">
          <p className="text-4xl">✿</p>
          <h1 className="mt-3 text-xl font-black text-[#6e5546]">{expired ? "这张贺卡链接已过期" : "贺卡链接不完整"}</h1>
          <p className="mt-2 text-sm text-[#a68b76]">免费版链接 7 天有效，买断版长期有效。你也可以亲手为重要的人做一张。</p>
          <Link href="/online-tools/newyear-card" className="mt-5 inline-block rounded-full bg-[#c49a6c] px-6 py-3 font-bold text-white">恩禾 ENHE AI 跨年贺卡</Link>
        </div>
      )}
    </main>
  );
}
