import { buildHomepageAvatarSrc } from "@/lib/homepage-avatar";
import { getDefaultAvatar } from "@/lib/default-avatar";
import { prisma } from "@/lib/db";
import { findProductReviewPurchases, getProductReviewLabel, isIndependentProductReviewer } from "@/lib/public-product-reviews";
import type { RedesignLocale } from "@/components/redesign/types";
import { mapHomepageCommentCards, type HomepageCommentCard } from "./homepage-comment-display";

export async function getHomepageCommentCards(locale: RedesignLocale): Promise<HomepageCommentCard[]> {
  if (!process.env.DATABASE_URL?.trim() && process.env.ENHE_ADMIN_VISUAL_FIXTURE !== "1") return [];

  try {
    const comments = await prisma.comment.findMany({
      where: {
        status: "approved", showOnHomepage: true,
        tool: { status: "published" }, user: { isTestData: false }
      },
      select: {
        id: true,
        content: true,
        rating: true,
        tool: { select: { id: true, name: true, englishName: true, creatorId: true } },
        user: { select: { id: true, nickname: true, avatar: true, role: true, isTestData: true } }
      },
      orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
      take: 5
    });

    const publicComments = comments.filter(({ user }) => !user.isTestData);
    const purchases = await findProductReviewPurchases(
      publicComments.filter(({ user, tool }) => isIndependentProductReviewer(user, tool.creatorId))
        .map(({ user, tool }) => ({ userId: user.id, toolId: tool.id })),
    );

    return mapHomepageCommentCards(
      publicComments.map((comment) => ({
        id: comment.id,
        content: comment.content,
        sourceLabel: getProductReviewLabel(
          comment.user, comment.tool.creatorId, purchases.has(`${comment.tool.id}:${comment.user.id}`), locale,
        ),
        rating: isIndependentProductReviewer(comment.user, comment.tool.creatorId) ? comment.rating : null,
        nickname: comment.user.nickname,
        avatar: buildHomepageAvatarSrc(comment.user.id, comment.user.avatar) || getDefaultAvatar(comment.user.nickname || comment.id),
        toolName: comment.tool.name,
        englishToolName: comment.tool.englishName
      })),
      locale
    );
  } catch {
    return [];
  }
}
