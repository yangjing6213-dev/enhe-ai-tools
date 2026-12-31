import { prisma } from "../src/lib/db";
import { wordsPath, wordsPrice, wordsSlug, wordsSpecName } from "../src/lib/words-2027/product";

// Explicit release step. Preserve the tool ID and all historical orders and price specs.
async function main() {
  const data = {
    name: "特别想对你说",
    englishName: "Just for You",
    type: "online" as const,
    shortDescription: `把你特别想对 TA 说的话，藏在这张电影票里。选 15 张照片，写 10 句心里话。免费预览，生成分享链接每次 ${wordsPrice} 元，会员和原买断用户免费。`,
    content: `TA 撕开票根，就能读到你写的 10 句心里话，再翻看你选的 15 张照片。制作和预览免费，登录后可生成分享链接。有效会员和原跨年贺卡买断用户免费，其他用户每次 ${wordsPrice} 元，支持支付宝和微信支付。请仅向信任的人发送链接。`,
    valueProposition: `把 15 张照片和 10 句心里话做成一张电影票。免费预览，会员和原买断用户免费生成分享链接，其他用户每次 ${wordsPrice} 元。`,
    coverImage: "/api/product-covers/newyear-card?v=letter-1",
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
  console.log("newyear-card updated to Just for You");
}

main().catch(() => { console.error("words-2027 setup failed"); process.exitCode = 1; }).finally(() => prisma.$disconnect());
