import { prisma } from "@/lib/db";
import type { Locale } from "@/lib/dictionaries";

type Reviewer = { id: string; role: "user" | "admin"; isTestData: boolean };

export function getProductReviewLabel(user: Reviewer, creatorId: string | null, purchased: boolean, locale: Locale) {
  if (user.id === creatorId) return locale === "en" ? "Author's note" : "作者使用说明";
  if (user.role === "admin") return locale === "en" ? "ENHE team" : "ENHE 团队";
  if (purchased) return locale === "en" ? "Verified purchase" : "已购买";
  return undefined;
}

export function isIndependentProductReviewer(user: Reviewer, creatorId: string | null) {
  return user.role === "user" && !user.isTestData && user.id !== creatorId;
}

export async function findProductReviewPurchases(pairs: { userId: string; toolId: string }[]) {
  if (!pairs.length) return new Set<string>();
  const purchased = await prisma.toolPurchase.findMany({
    where: {
      OR: pairs,
      amount: { gt: 0 },
      order: {
        isTestData: false,
        orderStatus: { in: ["paid", "activated"] },
        paidAt: { not: null },
        refundRecords: { none: { status: "completed" } },
      },
    },
    select: { userId: true, toolId: true },
  });
  return new Set(purchased.map(({ userId, toolId }) => `${toolId}:${userId}`));
}
