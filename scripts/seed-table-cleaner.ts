import { prisma } from "../src/lib/db";

// Idempotent: publish 首月 AI 工具「表格清洗 + 经营摘要」as an online tool
// priced 9.9 元终身买断，免费更新. Run on the server after deploy.
async function main() {
  const data = {
    name: "表格清洗 + 经营摘要",
    englishName: "Table Cleaner + Business Summary",
    type: "online" as const,
    shortDescription:
      "上传 Excel/CSV，自动去重、统一格式、标出异常，并生成经营摘要和图表。9.9 元终身买断，免费更新。",
    content:
      "上传一张乱表格，自动清洗成可用的干净表，并给出一页经营摘要和图表，导出带走。清洗改了什么逐条可见，不静默删数据；摘要数字可追溯到原表；表格只在浏览器处理，默认不留存。免费额度可在线预览，全量清洗与导出需 9.9 元终身买断解锁，后续更新免费。没有免费下载试用版。",
    valueProposition: "乱表一键变干净，经营情况一页看清。9.9 元终身买断，免费更新。",
    coverImage: "/api/product-covers/table-cleaner",
    deliveryMode: "online",
    onlineUrl: "/online-tools/table-cleaner",
    isVipRequired: false,
    isMemberOnly: false,
    isDownloadPaid: false,
    isHomeRecommended: true,
    downloadPrice: 9.9,
    status: "published" as const,
    version: "1.0.0",
    sortOrder: -100,
  };
  const tool = await prisma.tool.upsert({
    where: { slug: "table-cleaner" },
    update: data,
    create: { slug: "table-cleaner", ...data },
  });
  const existing = await prisma.toolPriceSpec.findFirst({
    where: { toolId: tool.id, name: "终身买断（免费更新）" },
  });
  if (existing) {
    await prisma.toolPriceSpec.update({
      where: { id: existing.id },
      data: { price: 9.9, status: "active", sortOrder: 0 },
    });
  } else {
    await prisma.toolPriceSpec.create({
      data: { toolId: tool.id, name: "终身买断（免费更新）", price: 9.9, status: "active", sortOrder: 0 },
    });
  }
  console.log(`table-cleaner published: tool=${tool.id}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
