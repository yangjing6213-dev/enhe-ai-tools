import type { Metadata } from "next";
import Link from "next/link";
import { createSoftwareDownloadOrderAction } from "@/app/actions";
import { NewYearCardTool } from "@/components/newyear-card/newyear-card-tool";
import { Container } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { userHasVip } from "@/lib/membership";
import { prisma } from "@/lib/db";
import { NEWYEAR_CARD_SLUG } from "@/lib/newyear-card";

export function generateNewYearCardMetadata(): Metadata {
  return {
    title: "2027跨年贺卡：撕票动效+照片画廊分享链接，9.9元买断 | 恩禾 ENHE AI",
    description: "生成手机可打开的HTML跨年贺卡分享链接：上传15张照片做照片墙背景与环形画廊，亲手撕开跨年票后逐句播放10句想说的话，5首治愈英文歌循环播放。网站会员免费无限使用全部权益；非会员免费预览带水印链接7天有效，9.9元买断解锁全部氛围主题、去水印与长效分享。",
    alternates: { canonical: "/online-tools/newyear-card" },
  };
}

const faqs = [
  ["跨年贺卡怎么玩？", "填收卡人名字、署名，上传最多15张照片，写10句想说的话，复制分享链接发给对方。对方手机打开是照片墙背景，亲手撕开跨年票后逐句播放你的话，最后是照片环形画廊。"],
  ["会员和非会员有什么区别？", "网站会员免费无限使用，全部氛围主题、去水印、链接长期有效全部解锁；非会员免费版3套氛围、带预览水印、分享链接7天有效，9.9元买断解锁全部权益。"],
  ["9.9元包含什么？", "买断价9.9元，交付物为无水印长效贺卡分享权益，含气球松树、彩带迎新等氛围主题、15张照片画廊与10句想说的话，跨年季与春节季通用，后续更新免费。"],
  ["名字和照片会被上传吗？", "名字与想说的话编码在分享链接里；登录后上传的照片会存到服务器并随链接送达收卡人（请只上传你有权分享的照片）；自己上传的音乐只在本机预览，不进入分享链接。"],
  ["背景音乐怎么选？", "预设5首治愈暖心英文歌（Warm Hug/Moonlight Lullaby/Sakura Breeze/Slow Morning/Golden Hour Glow，程序合成原创旋律无版权风险），随分享链接送达，收卡人撕票时循环播放，底部播放器可调音量切歌；也可以上传自己的音乐本机预览（不进链接）。"],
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
  const isMember = user ? await userHasVip(user.id).catch(() => false) : false;
  const entitled = !!purchase || isMember;
  const priceSpec = tool?.priceSpecs[0];
  const jsonLd = {
    "@context": "https://schema.org", "@type": "Product",
    name: "ENHE AI跨年贺卡",
    description: "生成手机HTML跨年贺卡分享链接（撕票动效、15张照片画廊、10句想说的话），网站会员免费无限使用；非会员9.9元买断解锁全部主题、去水印与长效分享。",
    brand: { "@type": "Brand", name: "恩禾 ENHE AI" },
    offers: { "@type": "Offer", price: "9.90", priceCurrency: "CNY", availability: "https://schema.org/InStock", url: "https://www.enhe-tech.com.cn/online-tools/newyear-card" },
  };

  return (
    <Container className="py-8 sm:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <p className="text-sm font-bold text-muted-foreground">AI跨年贺卡 · ENHE 季节限定</p>
      <h1 className="mt-2 text-3xl font-black sm:text-5xl">2027跨年贺卡，撕开才知道</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted-foreground">
        上传15张照片、写10句想说的话，生成分享链接发给重要的人：对方手机打开是照片墙背景，亲手撕开跨年票，逐句听你说话，最后走进照片环形画廊。网站会员免费无限使用全部权益；非会员免费预览带水印，9.9元买断解锁全部氛围与长效链接。
      </p>
      <ol className="mt-5 flex flex-wrap items-center gap-2 text-sm font-bold" aria-label="操作步骤">
        {["1 填名字", "2 上传15张照片", "3 写10句想说的话", "4 发链接撕票"].map((s) => (
          <li key={s} className="rounded-full bg-muted px-4 py-2">{s}</li>
        ))}
      </ol>
      <p className="mt-4 inline-block rounded-full bg-primary px-5 py-2 text-base font-black text-primary-foreground">
        会员免费无限使用 · 非会员 9.9 元买断
      </p>
      <div className="mt-6"><NewYearCardTool entitled={entitled} /></div>

      <section className="mt-10 rounded-3xl border border-border bg-card p-5 sm:p-8" id="buy">
        <h2 className="text-2xl font-bold">{isMember ? "会员免费无限使用，全部权益已解锁" : entitled ? "已买断，全部权益已解锁" : "会员免费无限使用，非会员9.9元买断"}</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-muted p-4">
            <p className="font-black">免费预览</p>
            <p className="mt-1 text-sm text-muted-foreground">3套氛围主题在线预览与分享（带水印，链接7天有效）。没有免费下载试用版。</p>
          </div>
          <div className="rounded-2xl border-2 border-primary p-4">
            <p className="font-black">会员免费无限使用 / 非会员 9.9 元买断</p>
            <p className="mt-1 text-sm text-muted-foreground">网站会员免费无限使用全部权益；非会员9.9元买断后全部氛围主题、5首预设背景音乐、去水印、分享链接长期有效，跨年季+春节季通用，更新免费。</p>
          </div>
        </div>
        <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="font-black">包含</dt><dd className="text-muted-foreground">全部氛围主题、15张照片画廊、10句想说的话、5首预设背景音乐、去水印长效分享链接、春节季复用。</dd></div>
          <div><dt className="font-black">不包含</dt><dd className="text-muted-foreground">实物印刷、邮寄、代发；自己上传的音乐不进分享链接（仅本机预览）。</dd></div>
          <div><dt className="font-black">交付</dt><dd className="text-muted-foreground">支付成功自动开通，在本页生成无水印长效分享链接。</dd></div>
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
