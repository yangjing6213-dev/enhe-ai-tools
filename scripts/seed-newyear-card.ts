import { prisma } from "../src/lib/db";

// Idempotent: publish ENHE AI跨年贺卡·年度关键词海报, 9.9 元买断（跨年+春节通用）.
// Run inside the app container after deploy.
async function main() {
  const data = {
    name: "AI跨年贺卡·年度关键词海报",
    englishName: "AI New Year Card + Annual Keyword Poster",
    type: "online" as const,
    shortDescription: "填名字选关键词，生成2027跨年贺卡竖版海报。免费预览带水印，9.9元买断解锁高清无水印、6套模板与祝福文案包。",
    content: "填收卡人名字、选关系和年度关键词，即时生成1080×1440跨年贺卡海报，程序排版零错字，名字只在浏览器处理不上传。免费预览带水印不可下载；9.9元买断解锁高清无水印下载、全部6套模板（烟花/红金/极简/国潮/星空/手写）与祝福文案包，跨年季与春节季通用，后续更新免费。没有免费下载试用版。",
    valueProposition: "一分钟生成专属2027跨年贺卡。9.9元买断，跨年+春节通用。",
    coverImage: "/api/product-covers/newyear-card",
    deliveryMode: "online",
    onlineUrl: "/online-tools/newyear-card",
    isVipRequired: false,
    isMemberOnly: false,
    isDownloadPaid: false,
    isHomeRecommended: true,
    downloadPrice: 9.9,
    status: "published" as const,
    version: "1.0.0",
    sortOrder: -110,
  };
  const tool = await prisma.tool.upsert({
    where: { slug: "newyear-card" },
    update: data,
    create: { slug: "newyear-card", ...data },
  });
  const existing = await prisma.toolPriceSpec.findFirst({
    where: { toolId: tool.id, name: "买断（跨年+春节通用）" },
  });
  if (existing) {
    await prisma.toolPriceSpec.update({ where: { id: existing.id }, data: { price: 9.9, status: "active", sortOrder: 0 } });
  } else {
    await prisma.toolPriceSpec.create({ data: { toolId: tool.id, name: "买断（跨年+春节通用）", price: 9.9, status: "active", sortOrder: 0 } });
  }
  console.log(`newyear-card published: tool=${tool.id}`);
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
