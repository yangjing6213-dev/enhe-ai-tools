import { prisma } from "../src/lib/db";
import { wordsPath, wordsPrice, wordsSlug, wordsSpecName } from "../src/lib/words-2027/product";

// Explicit release step. Preserve the tool ID and all historical orders and price specs.
async function main() {
  const data = {
    name: "AI 想对你说",
    englishName: "AI Words for You",
    type: "online" as const,
    shortDescription: `2027 年想对 TA 说的话。用 15 张照片和 10 句话做一张跨年电影票，免费预览，会员免费生成分享链接，非会员每次 ${wordsPrice} 元。`,
    content: `撕开票根，读完 2027 年想对 TA 说的话，再一起翻看 15 张照片。制作和预览免费，登录后生成分享链接。有效会员和原跨年贺卡买断用户免费，其他用户每次 ${wordsPrice} 元，支持支付宝和微信支付。请仅向信任的人发送链接。`,
    valueProposition: `用照片和 10 句心里话做一张跨年电影票。免费预览，会员免费，非会员每次生成分享链接 ${wordsPrice} 元。`,
    coverImage: "/api/product-covers/newyear-card?v=2027",
    deliveryMode: "online",
    onlineUrl: wordsPath,
    isVipRequired: false,
    isMemberOnly: false,
    isDownloadPaid: false,
    isHomeRecommended: true,
    downloadPrice: wordsPrice,
    status: "published" as const,
    version: "2.0.0",
    sortOrder: -110,
  };
  await prisma.$transaction(async tx => {
    const tool = await tx.tool.upsert({
      where: { slug: wordsSlug }, update: data, create: { slug: wordsSlug, ...data },
    });
    const spec = await tx.toolPriceSpec.findFirst({
      where: { toolId: tool.id, name: wordsSpecName }, orderBy: { createdAt: "asc" },
    });
    const price = { price: wordsPrice, status: "active" as const, sortOrder: 0 };
    const current = spec
      ? await tx.toolPriceSpec.update({ where: { id: spec.id }, data: price })
      : await tx.toolPriceSpec.create({ data: { toolId: tool.id, name: wordsSpecName, ...price } });
    await tx.toolPriceSpec.updateMany({
      where: { toolId: tool.id, id: { not: current.id }, status: "active" },
      data: { status: "disabled" },
    });
  });
  console.log("newyear-card updated to AI Words for You");
}

main().catch(() => { console.error("words-2027 setup failed"); process.exitCode = 1; }).finally(() => prisma.$disconnect());
