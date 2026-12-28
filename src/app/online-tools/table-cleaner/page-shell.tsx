import type { Metadata } from "next";
import Link from "next/link";
import { createSoftwareDownloadOrderAction } from "@/app/actions";
import { TableCleanerTool } from "@/components/table-cleaner/table-cleaner-tool";
import { Container } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const TABLE_CLEANER_SLUG = "table-cleaner";

export function generateTableCleanerMetadata(): Metadata {
  return {
    title: "表格清洗 + 经营摘要：乱表一键变干净 | 恩禾 ENHE AI",
    description:
      "上传 Excel/CSV，自动去重、统一格式、标出异常，并生成经营摘要和图表。表格只在浏览器处理不留存。29 元终身买断，免费更新。",
    alternates: { canonical: "/online-tools/table-cleaner" },
  };
}

const faqs = [
  ["支持什么格式？", ".xlsx / .csv，单文件 ≤10MB、≤50000 行，第一行请放表头。"],
  ["免费额度能做什么？", "在线预览清洗报告与经营摘要（单表 200 行内、解读前 3 条）；全量清洗和导出需买断。没有免费下载试用版。"],
  ["29 元是月费吗？", "不是。29 元终身买断，后续更新免费。"],
  ["我的表格会被保存吗？", "不会。表格只在你的浏览器里解析和清洗，不上传服务器、不留存。"],
  ["清洗会不会误删？", "每处修改都在清洗报告中列明，可关掉去重或恢复看原表，不静默删数据。"],
];

export async function TableCleanerPageShell() {
  const user = await getCurrentUser().catch(() => null);
  const tool = await prisma.tool
    .findFirst({
      where: { slug: TABLE_CLEANER_SLUG, status: "published" },
      include: { priceSpecs: { where: { status: "active" }, orderBy: { sortOrder: "asc" } } },
    })
    .catch(() => null);
  const purchase =
    user && tool
      ? await prisma.toolPurchase
          .findUnique({ where: { userId_toolId: { userId: user.id, toolId: tool.id } } })
          .catch(() => null)
      : null;
  const entitled = !!purchase;
  const priceSpec = tool?.priceSpecs[0];

  return (
    <Container className="py-12">
      <p className="text-sm font-bold text-muted-foreground">ENHE 每月 AI 工具 · 首月产品</p>
      <h1 className="mt-2 text-3xl font-black sm:text-4xl">表格清洗 + 经营摘要</h1>
      <p className="mt-3 max-w-3xl text-muted-foreground">
        上传一张乱表格，自动去重、统一日期金额格式、合并同义类别、逐条标出异常，并给出一页经营摘要和图表，导出带走。
        清洗改了什么逐条可见，摘要数字可追溯到原表，表格默认不留存。
      </p>
      <p className="mt-3 font-bold">29 元终身买断，免费更新。</p>

      <div className="mt-8">
        <TableCleanerTool entitled={entitled} />
      </div>

      <section className="mt-10 rounded-3xl border border-border bg-card p-5 sm:p-8" id="buy">
        <h2 className="text-2xl font-bold">{entitled ? "已买断，全量功能已解锁" : "买断解锁全量清洗与导出"}</h2>
        <p className="mt-2 text-muted-foreground">
          免费额度可在线预览；29 元终身买断后解锁全量清洗、.xlsx/.csv 导出与后续免费更新。没有免费下载试用版。
        </p>
        {!entitled &&
          (tool && priceSpec ? (
            user ? (
              <form action={createSoftwareDownloadOrderAction} className="mt-4 flex flex-wrap items-center gap-3">
                <input type="hidden" name="toolId" value={tool.id} />
                <input type="hidden" name="priceSpecId" value={priceSpec.id} />
                <label className="text-sm font-semibold">
                  支付方式
                  <select name="paymentMethod" className="ml-2 min-h-11 rounded-full border border-border bg-background px-3" defaultValue="alipay">
                    <option value="alipay">支付宝</option>
                    <option value="wechat">微信支付</option>
                  </select>
                </label>
                <button type="submit" className="min-h-11 rounded-full bg-primary px-6 py-3 font-bold text-primary-foreground">
                  29 元终身买断
                </button>
              </form>
            ) : (
              <p className="mt-4">
                <Link className="font-bold underline" href="/login?returnTo=%2Fonline-tools%2Ftable-cleaner">
                  登录后买断
                </Link>
                （29 元终身买断，免费更新）
              </p>
            )
          ) : (
            <p className="mt-4 font-semibold">购买通道准备中，免费预览可先使用。</p>
          ))}
      </section>

      <section className="mt-10">
        <h2 className="text-2xl font-bold">常见问题</h2>
        <dl className="mt-4 space-y-4">
          {faqs.map(([q, a]) => (
            <div key={q} className="rounded-2xl border border-border p-4">
              <dt className="font-bold">{q}</dt>
              <dd className="mt-1 text-muted-foreground">{a}</dd>
            </div>
          ))}
        </dl>
      </section>
    </Container>
  );
}
