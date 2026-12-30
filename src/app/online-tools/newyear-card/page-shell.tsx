import type { Metadata } from "next";
import Link from "next/link";
import { createSoftwareDownloadOrderAction } from "@/app/actions";
import { NewYearCardTool } from "@/components/newyear-card/newyear-card-tool";
import { Container } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { NEWYEAR_CARD_SLUG } from "@/lib/newyear-card";

export function generateNewYearCardMetadata(): Metadata {
  return {
    title: "2027跨年贺卡生成：年度关键词海报，9.9元买断 | 恩禾 ENHE AI",
    description: "填名字、选关系和年度关键词，生成专属2027跨年贺卡竖版海报（1080×1440）。免费预览带水印，9.9元买断解锁高清无水印、6套模板与祝福文案包，春节季通用。",
    alternates: { canonical: "/online-tools/newyear-card" },
  };
}

const faqs = [
  ["跨年贺卡怎么生成？", "填收卡人名字和署名，选关系、年度关键词和模板风格，页面即时生成竖版贺卡预览，全程在浏览器完成。"],
  ["免费能下载吗？", "不能。免费仅在线预览（带水印）；9.9元买断后解锁1080×1440高清无水印PNG下载。没有免费下载试用版。"],
  ["9.9元包含什么？", "买断价9.9元，交付物为高清无水印贺卡下载权益，含全部6套模板（烟花/红金/极简/国潮/星空/手写）和祝福文案包，跨年季与春节季通用，后续更新免费。"],
  ["名字会被上传吗？", "不会。贺卡用程序排版在你的浏览器本地生成，名字和祝福不上传服务器、不留存，文字零错字。"],
  ["买断后怎么售后？", "支付成功自动开通；若支付后未解锁，凭订单号联系客服核查补开通。虚拟权益开通后不支持无理由退款，重复支付可联系处理。"],
];

export async function NewYearCardPageShell() {
  const user = await getCurrentUser().catch(() => null);
  const tool = await prisma.tool.findFirst({
    where: { slug: NEWYEAR_CARD_SLUG, status: "published" },
    include: { priceSpecs: { where: { status: "active" }, orderBy: { sortOrder: "asc" } } },
  }).catch(() => null);
  const purchase = user && tool
    ? await prisma.toolPurchase.findUnique({ where: { userId_toolId: { userId: user.id, toolId: tool.id } } }).catch(() => null)
    : null;
  const entitled = !!purchase;
  const priceSpec = tool?.priceSpecs[0];
  const jsonLd = {
    "@context": "https://schema.org", "@type": "Product",
    name: "ENHE AI跨年贺卡·年度关键词海报",
    description: "填名字选关键词生成2027跨年贺卡竖版海报，9.9元买断解锁高清无水印下载、6套模板与祝福文案包。",
    brand: { "@type": "Brand", name: "恩禾 ENHE AI" },
    offers: { "@type": "Offer", price: "9.90", priceCurrency: "CNY", availability: "https://schema.org/InStock", url: "https://www.enhe-tech.com.cn/online-tools/newyear-card" },
  };

  return (
    <Container className="py-8 sm:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <p className="text-sm font-bold text-muted-foreground">AI跨年贺卡 · ENHE 季节限定</p>
      <h1 className="mt-2 text-3xl font-black sm:text-5xl">2027跨年贺卡，一分钟生成</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted-foreground">
        填名字、选关系和你的年度关键词，生成专属跨年贺卡海报发朋友圈。免费预览带水印，9.9元买断解锁高清无水印下载、6套模板和祝福文案包。
      </p>
      <ol className="mt-5 flex flex-wrap items-center gap-2 text-sm font-bold" aria-label="操作步骤">
        {["1 填名字", "2 选关键词", "3 挑模板", "4 下载分享"].map((s) => (
          <li key={s} className="rounded-full bg-muted px-4 py-2">{s}</li>
        ))}
      </ol>
      <p className="mt-4 inline-block rounded-full bg-primary px-5 py-2 text-base font-black text-primary-foreground">
        9.9 元买断 · 高清无水印 + 6套模板 + 文案包
      </p>
      <div className="mt-6"><NewYearCardTool entitled={entitled} /></div>

      <section className="mt-10 rounded-3xl border border-border bg-card p-5 sm:p-8" id="buy">
        <h2 className="text-2xl font-bold">{entitled ? "已买断，高清下载已解锁" : "9.9元买断，解锁什么"}</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-muted p-4">
            <p className="font-black">免费预览</p>
            <p className="mt-1 text-sm text-muted-foreground">3套模板在线预览（带水印），不能下载。没有免费下载试用版。</p>
          </div>
          <div className="rounded-2xl border-2 border-primary p-4">
            <p className="font-black">9.9 元买断（交付物：高清无水印贺卡下载权益）</p>
            <p className="mt-1 text-sm text-muted-foreground">1080×1440高清PNG、全部6套模板、祝福文案包，跨年季+春节季通用，更新免费。</p>
          </div>
        </div>
        <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="font-black">包含</dt><dd className="text-muted-foreground">高清无水印下载、6套模板、祝福文案包、春节季复用。</dd></div>
          <div><dt className="font-black">不包含</dt><dd className="text-muted-foreground">实物印刷、邮寄、代发朋友圈；免费预览不含下载。</dd></div>
          <div><dt className="font-black">交付</dt><dd className="text-muted-foreground">支付成功自动开通，在本页直接下载PNG，无需等待发货。</dd></div>
          <div><dt className="font-black">售后</dt><dd className="text-muted-foreground">支付后未解锁凭订单号联系客服补开通；重复支付可联系处理。</dd></div>
        </dl>
        {!entitled && (tool && priceSpec ? (
          user ? (
            <form action={createSoftwareDownloadOrderAction} className="mt-4 flex flex-wrap items-center gap-3">
              <input type="hidden" name="toolId" value={tool.id} />
              <input type="hidden" name="priceSpecId" value={priceSpec.id} />
              <label className="text-sm font-semibold">支付方式
                <select name="paymentMethod" className="ml-2 min-h-11 rounded-full border border-border bg-background px-3" defaultValue="alipay">
                  <option value="alipay">支付宝</option><option value="wechat">微信支付</option>
                </select>
              </label>
              <button type="submit" className="min-h-11 rounded-full bg-primary px-6 py-3 font-bold text-primary-foreground">9.9 元买断解锁</button>
            </form>
          ) : (
            <p className="mt-4"><Link className="font-bold underline" href="/login?returnTo=%2Fonline-tools%2Fnewyear-card">登录后买断</Link>（9.9元买断，跨年+春节通用）</p>
          )
        ) : <p className="mt-4 font-semibold">购买通道准备中，免费预览可先使用。</p>)}
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-bold">常见问题</h2>
        <div className="mt-3 divide-y divide-border rounded-2xl border border-border">
          {faqs.map(([q, a]) => (
            <details key={q} className="p-4"><summary className="cursor-pointer font-bold">{q}</summary>
              <p className="mt-2 text-muted-foreground">{a}</p></details>
          ))}
        </div>
      </section>
    </Container>
  );
}
