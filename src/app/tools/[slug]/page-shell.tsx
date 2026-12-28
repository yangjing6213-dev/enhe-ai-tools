import { projectTypeLabel } from "@/lib/ai-workflows/project-types";
import { isAccountServiceCheckoutPaused } from "@/lib/account-service-sales";
import { findProductReviewPurchases, getProductReviewLabel, isIndependentProductReviewer } from "@/lib/public-product-reviews";
import "@/styles/redesign/software.css";

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Bot, RotateCcw, ShieldCheck, Star, Terminal, type LucideIcon } from "lucide-react";
import { notFound, permanentRedirect } from "next/navigation";
import {
  createCommentAction,
  deletePublicCommentAction,
  createSoftwareDownloadOrderAction,
} from "@/app/actions";
import { FormSubmitButton } from "@/components/form-submit-button";
import { HoldDeleteForm } from "@/components/hold-delete-form";
import { CreatorContactForm } from "@/components/creator-contact-form";
import { StarRatingInput, CommentRatingDisplay } from "@/components/star-rating-input";
import { ProductVideoPlayer } from "@/components/product-video-player";
import { ProductShareCard } from "@/components/product-share-card";
import { StructuredData } from "@/components/structured-data";
import { Badge, ButtonLink, Container, SectionTitle } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { ToolCard } from "@/components/tool-card";
import { ToolRichContent } from "@/components/tool-rich-content";
import { UserAvatar } from "@/components/user-avatar";
import { EmojiText } from "@/components/emoji-text";
import { MembershipDeliveryLinks } from "@/components/membership/membership-delivery-links";
import { getProtectedModelDeliveryContent } from "@/lib/protected-model-downloads";
import { MembershipDownloadGate } from "@/components/membership/membership-download-gate";
import { userHasVip } from "@/lib/membership";
import { getMemberDownloadDecision } from "@/lib/membership-plans";
import { AiWorkflowInstallPanel } from "@/app/ai-workflows/workflow-interactions";
import { InstallPromptButton } from "./install-prompt-button";
import { MobilePurchaseBar } from "./mobile-purchase-bar";
import { AiWorkflowCoverImage } from "@/app/ai-workflows/workflow-cover-image";
import { AiWorkflowContent } from "@/app/ai-workflows/workflow-content";
import { getCurrentUser } from "@/lib/auth";
import { enheOrganizationReference } from "@/lib/brand-entity";
import { prisma } from "@/lib/db";
import { getDefaultAvatar } from "@/lib/default-avatar";
import { getDictionary, type Locale } from "@/lib/dictionaries";
import { resolveToolImageSrc } from "@/lib/tool-image";
import { resolveUserAvatarSrc } from "@/lib/user-avatar";
import { resolveProductVideos, resolveProductVideoSrc } from "@/lib/product-video";
import {
  buildCanonicalToolPath,
  getCanonicalToolSlug,
} from "@/lib/public-slugs";
import { publicPageCacheSeconds } from "@/lib/public-routes";
import { resolvePublicToolSlug } from "@/lib/public-content";
import {
  buildBreadcrumbSchema,
  buildAvailableLanguageAlternates,
  buildFaqSchema,
  buildLocalePath,
  buildMerchantReturnPolicyReference,
  buildPageMetadata,
  buildProductStructuredData,
  getRevenuePageSeoTitle,
  buildToolMetaDescription,
  buildToolMetadataTitle,
  buildToolStructuredData,
} from "@/lib/seo";
import {
  buildLocalizedToolFaqItems,
  buildLocalizedToolLongContent,
  buildLocalizedToolMetaDescription,
  buildLocalizedToolMetaHeading,
  buildLocalizedToolOfferName,
  replaceLegacyMemberPurchaseLine,
  buildLocalizedToolOptionalText,
  buildLocalizedToolSummary,
  buildLocalizedToolTagItems,
  buildLocalizedToolTutorialItems,
  getApprovedLocalizedToolName,
  resolveLocalizedToolCategoryName,
  resolveLocalizedToolIdentity,
  shouldIndexEnglishToolPage,
} from "@/lib/tool-localization";
import { getPrimaryToolPrice } from "@/lib/tool-price-specs";
import { getToolOverviewHeading, getWorkflowDeliveryCopy } from "@/lib/tool-detail-copy";
import { normalizeToolUsageSteps, parseToolChangelogVersion } from "@/lib/tool-usage-instructions";
import { normalizeGitHubRepositoryUrl, resolveAiWorkflowDeliveryMode } from "@/lib/ai-workflows/rules";
import { resolveAiWorkflowTopicLabel } from "@/lib/ai-workflows/topic-label";
import {
  getPublicDownloadLinks,
  canOpenProtectedDownloadEntry,
  canShowDownloadLinkArea,
  getDownloadCtaLabel,
  getDownloadLinkContent,
  linkifyDownloadLinkContent,
  resolveSoftwareDownloadCtaHref,
} from "@/lib/tool-download-link";
import { getVisibleToolMetrics } from "@/lib/tool-metrics";
import { resolveSafeReturnPath } from "@/lib/safe-return-path";

export const toolDetailPageRevalidate = publicPageCacheSeconds;

export function resolveToolDetailSchemaPrice({
  toolType,
  isDownloadPaid,
  servicePrice,
}: {
  toolType: "software" | "online" | "skill_learning" | "ai_skill" | "ai_workflow" | "ai_model" | "comfyui_workflow";
  isDownloadPaid: boolean;
  servicePrice: number;
}) {
  if (Number.isFinite(servicePrice) && servicePrice > 0) return servicePrice;
  if (
    toolType === "skill_learning" &&
    Number.isFinite(servicePrice) &&
    servicePrice <= 0
  ) {
    return 0;
  }
  if ((toolType === "software" || toolType === "ai_skill" || toolType === "ai_model" || toolType === "comfyui_workflow") && !isDownloadPaid) return 0;
  return null;
}

export function buildFreeToolDetailOffer(url: string) {
  return {
    "@type": "Offer",
    price: "0.00",
    priceCurrency: "CNY",
    availability: "https://schema.org/InStock",
    hasMerchantReturnPolicy: buildMerchantReturnPolicyReference(url),
    url,
  };
}

export async function generateToolDetailPageMetadata(
  forceLocale: Locale,
  slug: string,
  routeBasePath = "/software",
): Promise<Metadata> {
  const t = getDictionary(forceLocale);
  const routeType = routeBasePath === "/ai-models"
    ? "ai_model"
    : routeBasePath === "/ai-skills"
    ? "ai_skill"
    : routeBasePath === "/ai-workflows"
      ? "ai_workflow"
      : routeBasePath === "/comfyui-workflows"
        ? "comfyui_workflow"
      : routeBasePath === "/skill-learning"
        ? "skill_learning"
        : routeBasePath === "/account-services"
          ? "online"
          : "software";
  if (!process.env.DATABASE_URL?.trim()) {
    const metadata = buildPageMetadata({
      title: `${getToolOverviewHeading(routeType, forceLocale)} - ${t.brand}`,
      description:
        forceLocale === "en"
          ? "UNVERIFIED - Product detail content is not available in this local preview."
          : "UNVERIFIED - 产品详情内容尚未在此本地预览中验证。",
      path: `${routeBasePath}/${slug}`,
      locale: forceLocale === "en" ? "en_US" : "zh_CN",
      localeKey: forceLocale,
    });
    metadata.robots = {
      index: false,
      follow: true,
    };
    return metadata;
  }

  const slugMatch = await resolvePublicToolSlug(slug);
  const tool = slugMatch
    ? await prisma.tool.findUnique({
        where: { id: slugMatch.id },
        select: {
          slug: true,
          name: true,
          englishName: true,
          shortDescription: true,
          content: true,
          coverImage: true,
          status: true,
          type: true,
        },
      })
    : null;
  const canonicalSlug = slugMatch?.canonicalSlug ?? slug;
  const canonical = tool
    ? buildCanonicalToolPath(tool, forceLocale)
    : buildLocalePath(`${routeBasePath}/${canonicalSlug}`, forceLocale);
  if (!tool || tool.status !== "published") {
    return buildPageMetadata({
      title: `${getToolOverviewHeading(routeType, forceLocale)} - ${t.brand}`,
      description: t.listing.emptyText,
      path: canonical,
      locale: forceLocale === "en" ? "en_US" : "zh_CN",
      localeKey: forceLocale,
    });
  }

  const approvedName = getApprovedLocalizedToolName(tool.slug, forceLocale);
  const revenuePageSeoTitle = getRevenuePageSeoTitle(
    canonicalSlug,
    forceLocale,
  );
  const metadata = buildPageMetadata({
    title: approvedName ? `${approvedName} | ${t.brand}` : buildToolMetadataTitle({
      name:
        revenuePageSeoTitle ?? buildLocalizedToolMetaHeading(tool, forceLocale),
      englishName:
        revenuePageSeoTitle || forceLocale === "en" ? null : tool.englishName,
      brand: t.brand,
      locale: forceLocale,
      maxLength: revenuePageSeoTitle
        ? forceLocale === "en"
          ? 58
          : 38
        : undefined,
    }),
    description: buildToolMetaDescription({
      name: buildLocalizedToolMetaHeading(tool, forceLocale),
      englishName: forceLocale === "en" ? null : tool.englishName,
      description: tool.type === "ai_workflow"
        ? buildLocalizedToolOptionalText(tool.shortDescription, forceLocale, { allowUntranslated: true })
        : buildLocalizedToolMetaDescription(tool, forceLocale),
      brand: t.brand,
      locale: forceLocale,
      type:
        tool.type === "online"
          ? "online"
          : tool.type === "skill_learning"
            ? "skill_learning"
            : tool.type === "ai_skill"
              ? "ai_skill"
            : "software",
    }),
    path: canonical,
    image: resolveToolImageSrc(tool.coverImage) || (tool.type === "ai_workflow" ? `/api/ai-workflows/covers/${encodeURIComponent(tool.slug)}` : null),
    locale: forceLocale === "en" ? "en_US" : "zh_CN",
    localeKey: forceLocale,
    languageAlternates: buildAvailableLanguageAlternates(
      canonical,
      shouldIndexEnglishToolPage(tool) ? ["zh", "en"] : ["zh"],
    ),
  });

  if (forceLocale === "en" && !shouldIndexEnglishToolPage(tool)) {
    metadata.robots = {
      index: false,
      follow: true,
    };
  }

  return metadata;
}

export async function ToolDetailPageShell({
  slug,
  forceLocale,
  expectedType,
}: {
  slug: string;
  forceLocale: Locale;
  expectedType?: "software" | "online" | "skill_learning" | "ai_skill" | "ai_workflow" | "ai_model" | "comfyui_workflow";
}) {
  if (!process.env.DATABASE_URL?.trim()) notFound();

  const [user, slugMatch] = await Promise.all([
    getCurrentUser(),
    resolvePublicToolSlug(slug),
  ]);
  if (!slugMatch) notFound();
  const t = getDictionary(forceLocale);
  const td = t.toolDetail;
  const tool = await prisma.tool.findUnique({
    where: { id: slugMatch.id },
    include: {
      category: true,
      creator: { select: { id: true, nickname: true, avatar: true, creatorBio: true } },
      downloadFile: true,
      tagLinks: {
        include: { tag: true },
        orderBy: { tag: { sortOrder: "asc" } },
      },
      tutorials: { where: { status: "active" }, orderBy: { sortOrder: "asc" } },
      faqs: { where: { status: "active" }, orderBy: { sortOrder: "asc" } },
      changelogs: {
        where: { status: "active" },
        orderBy: [{ releaseDate: "desc" }, { sortOrder: "asc" }],
      },
      priceSpecs: {
        where: { status: "active" },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      },
      comments: {
        where: { status: "approved", user: { isTestData: false } },
        include: { user: true },
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      },
      aiWorkflowCandidate: { include: { topic: true } },
    },
  });
  if (!tool || tool.status !== "published") notFound();

  const canonicalSlug = getCanonicalToolSlug(tool);
  if (slug !== canonicalSlug || (expectedType && tool.type !== expectedType)) {
    permanentRedirect(buildCanonicalToolPath(tool, forceLocale));
  }

  const accountServiceCheckoutPaused = isAccountServiceCheckoutPaused(tool);
  const memberOnly = tool.isMemberOnly === true;
  const productCreator = tool.type === "software" || tool.type === "ai_skill" || tool.type === "ai_model" || tool.type === "comfyui_workflow" ? tool.creator : null;
  const creatorProfile = productCreator
    ? await (async () => {
        const [productCount, latestProducts, rating, avatarSrc] = await Promise.all([
          prisma.tool.count({
            where: { creatorId: productCreator.id, type: { in: ["software", "ai_skill", "ai_model", "comfyui_workflow"] }, status: "published" },
          }),
          prisma.tool.findMany({
            where: { creatorId: productCreator.id, type: { in: ["software", "ai_skill", "ai_model", "comfyui_workflow"] }, status: "published" },
            orderBy: { createdAt: "desc" },
            take: 5,
            select: { id: true, slug: true, name: true, englishName: true, type: true },
          }),
          prisma.comment.findMany({
            where: {
              status: "approved",
              rating: { gte: 1, lte: 5 },
              userId: { not: productCreator.id },
              user: { role: "user", isTestData: false },
              tool: { is: { creatorId: productCreator.id, type: { in: ["software", "ai_skill", "ai_model", "comfyui_workflow"] }, status: "published" } },
            },
            distinct: ["userId", "toolId"],
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            select: { rating: true },
          }),
          resolveUserAvatarSrc(productCreator.avatar),
        ]);
        return {
          creator: productCreator,
          productCount,
          latestProducts,
          ratingAverage: rating.length ? rating.reduce((sum, { rating }) => sum + (rating ?? 0), 0) / rating.length : null,
          ratingCount: rating.length,
          avatarSrc,
        };
      })()
    : null;

  const localizedTool = resolveLocalizedToolIdentity(tool, forceLocale);
  const isAiWorkflow = tool.type === "ai_workflow";
  const workflowDeliveryMode = isAiWorkflow && tool.aiWorkflowCandidate
    ? resolveAiWorkflowDeliveryMode({
        candidateStatus: tool.aiWorkflowCandidate.status,
        candidateFileId: tool.aiWorkflowCandidate.fileId,
        toolFileId: tool.downloadFileId,
      })
    : "package";
  const localizedCategoryName = resolveLocalizedToolCategoryName(
    tool.category?.name,
    tool.type,
    forceLocale,
  );
  const softwareTypeLabel = /\bwindows\b/i.test(tool.systemRequirement ?? "")
    ? forceLocale === "en" ? "Windows Desktop Tool" : "Windows 桌面工具"
    : td.software;
  const typeLabel = {
    software: softwareTypeLabel,
    ai_skill: td.aiSkill,
    ai_model: forceLocale === "en" ? "Local AI Model" : "本地部署模型",
    skill_learning: td.skillLearning,
    ai_workflow: forceLocale === "en" ? "Project" : "项目",
    comfyui_workflow: forceLocale === "en" ? "ComfyUI Workflow" : "ComfyUI 工作流",
    online: td.online,
  }[tool.type];
  const categoryAndType = new Set([localizedCategoryName ?? td.uncategorized, typeLabel]);
  const shouldShowSecondaryName =
    forceLocale === "zh" && Boolean(localizedTool.secondaryName);
  const toolLocalizationInput = {
    slug: tool.slug,
    name: tool.name,
    englishName: tool.englishName,
    shortDescription: tool.shortDescription,
    content: tool.content,
    type: tool.type,
    categoryName: tool.category?.name,
    workflowDeliveryMode: tool.aiWorkflowCandidate ? workflowDeliveryMode : undefined,
    isDownloadPaid: tool.isDownloadPaid,
    isMemberOnly: memberOnly,
    workflowPackagePrice: getPrimaryToolPrice(tool.priceSpecs, tool.downloadPrice),
  };
  const localizedSummary = accountServiceCheckoutPaused
    ? forceLocale === "en" ? "Contact ENHE for guidance on ChatGPT Plus subscription options." : "如需了解 ChatGPT Plus 的使用范围和订阅方式，可联系恩禾客服。"
    : isAiWorkflow
      ? buildLocalizedToolOptionalText(tool.shortDescription, forceLocale, { allowUntranslated: true })
      : buildLocalizedToolSummary(toolLocalizationInput, forceLocale, { preferAuthored: true });
  const localizedValue = accountServiceCheckoutPaused
    ? null
    : (forceLocale === "en" ? tool.englishValueProposition : tool.valueProposition)?.trim();
  const authoredContent = isAiWorkflow
    ? buildLocalizedToolOptionalText(tool.content, forceLocale, { allowUntranslated: true }) || localizedSummary
    : buildLocalizedToolLongContent(toolLocalizationInput, forceLocale, { preferAuthored: true });
  const localizedLongContent = accountServiceCheckoutPaused ? localizedSummary
    : memberOnly ? replaceLegacyMemberPurchaseLine(authoredContent, forceLocale) : authoredContent;
  const localizedSystemRequirement = isAiWorkflow
    ? buildLocalizedToolOptionalText(tool.systemRequirement, forceLocale, { allowUntranslated: true }) || (forceLocale === "en" ? "See upstream setup requirements." : "请查看原仓库的运行要求。")
    : tool.systemRequirement;
  const visibleTutorials = buildLocalizedToolTutorialItems(
    tool.tutorials,
    toolLocalizationInput,
    forceLocale,
  );
  const visibleFaqs = buildLocalizedToolFaqItems(
    tool.faqs,
    toolLocalizationInput,
    forceLocale,
  );
  const visibleFaqPreview = accountServiceCheckoutPaused ? [] : visibleFaqs.slice(0, 4);
  const visibleChangelogs = tool.changelogs;
  const visibleUsageSteps = normalizeToolUsageSteps(tool.usageSteps);
  const hasHowToDelivery =
    (tool.type === "software" || tool.type === "ai_workflow" || tool.type === "ai_model" || tool.type === "comfyui_workflow") &&
    tool.deliveryMode === "how_to" &&
    visibleUsageSteps.length > 0 &&
    Boolean(tool.installPrompt?.trim());
  const displayedComments = tool.comments.filter(({ user }) => !user.isTestData);
  const reviewerPurchases = await findProductReviewPurchases(
    displayedComments.filter(({ user }) => isIndependentProductReviewer(user, tool.creatorId))
      .map(({ userId }) => ({ userId, toolId: tool.id })),
  );
  const visibleComments = (await Promise.all(
    displayedComments.map(async (comment) => ({
      ...comment,
      sourceLabel: getProductReviewLabel(comment.user, tool.creatorId, reviewerPurchases.has(`${tool.id}:${comment.user.id}`), forceLocale),
      publicRating: isIndependentProductReviewer(comment.user, tool.creatorId) ? comment.rating : null,
      avatarSrc:
        (await resolveUserAvatarSrc(comment.user.avatar)) ||
        getDefaultAvatar(comment.user.id),
      localizedAuthor:
        buildLocalizedToolOptionalText(comment.user.nickname, forceLocale) ||
        (forceLocale === "en" ? "Guest" : "匿名用户"),
      localizedContent: buildLocalizedToolOptionalText(
        comment.content,
        forceLocale,
      ),
      localizedAdminReply: comment.adminReply
        ? buildLocalizedToolOptionalText(comment.adminReply, forceLocale, {
            allowUntranslated: true,
          })
        : "",
    })),
  )).filter((comment) => Boolean(comment.localizedContent));
  const isAccountService = tool.type === "online";
  const isSkillLearning = tool.type === "skill_learning";
  const isAiSkill = tool.type === "ai_skill";
  const workflowLinkOnly = isAiWorkflow && Boolean(tool.aiWorkflowCandidate) && workflowDeliveryMode === "repository_link";
  const workflowPackageAwaitingReview = isAiWorkflow && tool.aiWorkflowCandidate?.status === "pending_pricing" && Boolean(tool.aiWorkflowCandidate.fileId) && tool.aiWorkflowCandidate.fileId === tool.downloadFileId;
  const isDownloadProduct = tool.type === "software" || isAiSkill || isAiWorkflow || tool.type === "ai_model" || tool.type === "comfyui_workflow";
  const activePriceSpecs = tool.priceSpecs.filter(
    (spec) => Number(spec.price) > 0,
  );
  const localizedPriceSpecs = (accountServiceCheckoutPaused || memberOnly ? [] : activePriceSpecs).map((spec, index) => ({
    ...spec,
    localizedName: buildLocalizedToolOfferName(
      spec.name,
      tool.type,
      forceLocale,
      index,
    ),
  }));
  const localizedTagItems = buildLocalizedToolTagItems(
    tool.tagLinks,
    forceLocale,
    tool.type,
  );
  const priceFallback = isDownloadProduct ? tool.downloadPrice : 0;
  const servicePrice = getPrimaryToolPrice(activePriceSpecs, priceFallback);
  const visibleToolMetrics = getVisibleToolMetrics({
    downloadCount: tool.downloadCount,
    usageCount: tool.usageCount,
  });
  const visibleUsageMetric = visibleToolMetrics.find(
    (metric) => metric.type === "usage",
  );
  const paidSoftware =
    (tool.type === "software" || tool.type === "ai_model" || tool.type === "comfyui_workflow") && tool.isDownloadPaid && servicePrice > 0;
  const paidAiSkill = isAiSkill && tool.isDownloadPaid && servicePrice > 0;
  const paidAiWorkflow = isAiWorkflow && tool.isDownloadPaid && servicePrice > 0;
  const memberHasAccess = Boolean(memberOnly && user && await userHasVip(user.id));
  const paidDownloadProduct = !memberOnly && (paidSoftware || paidAiSkill || paidAiWorkflow);
  const workflowVersionPurchase = user && isAiWorkflow && (paidAiWorkflow || memberOnly) && !memberHasAccess
    ? await prisma.aiWorkflowVersionPurchase.findFirst({
        where: {
          userId: user.id,
          toolId: tool.id,
          order: { is: {
            orderStatus: "activated",
            refundRecords: { none: { status: "pending" } },
            OR: [
              { paymentTransaction: { is: null } },
              { paymentTransaction: { is: { refundState: null } } },
              { paymentTransaction: { is: { refundState: "provider_rejected" } } },
            ],
          } },
        },
        include: { file: true },
        orderBy: { createdAt: "desc" },
      })
    : null;
  const effectiveDownloadFile = isAiWorkflow && (paidAiWorkflow || memberOnly) && !memberHasAccess
    ? workflowVersionPurchase?.file ?? null
    : tool.downloadFile;
  const isPurchasableAccountService = isAccountService && servicePrice > 0;
  const paidSkillCourse = isSkillLearning && servicePrice > 0;
  const hasStandalonePrice = paidDownloadProduct || isPurchasableAccountService || paidSkillCourse;
  const refundDescription = memberOnly
    ? forceLocale === "en"
      ? "For membership access, check the refund rules for your membership order. For earlier individual purchases, refer to the original order."
      : "通过会员权益获取的商品，请查看会员订单的退款规则。此前单独购买的商品按原订单处理。"
    : hasStandalonePrice || accountServiceCheckoutPaused
      ? forceLocale === "en"
        ? "Refund requests are handled under the published rules. Activated, downloaded, or used digital services are generally not eligible for no-reason refunds."
        : "符合退款条件时可提交申请；已开通、下载或使用的数字服务通常不支持无理由退款。"
      : forceLocale === "en"
        ? "There is no separate charge for this item. If you paid for it previously, refer to your original order."
        : "本商品当前不单独收费。如曾付费购买，请按原订单查看退款规则。";
  const refundPolicyCard = (
    <div className="product-refund-policy-card" data-refund-guarantee>
      <RotateCcw size={19} aria-hidden="true" />
      <div>
        <strong>{forceLocale === "en" ? "Refund guarantee" : "退款保障"}</strong>
        <p>{refundDescription}</p>
        <Link href={forceLocale === "en" ? "/en/legal/membership-refund" : "/legal/membership-refund"}>
          {forceLocale === "en" ? "Read the refund rules" : "查看完整退款规则"}
        </Link>
      </div>
    </div>
  );
  const isFreeSkillCourse = isSkillLearning && servicePrice <= 0;
  const coverImage = accountServiceCheckoutPaused ? null :
    resolveToolImageSrc(tool.coverImage) || (isAiWorkflow ? `/api/ai-workflows/covers/${encodeURIComponent(tool.slug)}` : null);
  const productVideos = resolveProductVideos([
    {
      url: tool.videoUrl,
      title: tool.videoTitle,
      description: tool.videoDescription,
    },
    {
      url: tool.videoUrl2,
      title: tool.videoTitle2,
      description: tool.videoDescription2,
    },
    {
      url: tool.videoUrl3,
      title: tool.videoTitle3,
      description: tool.videoDescription3,
    },
  ]).map((video) => ({
    ...video,
    title: buildLocalizedToolOptionalText(video.title, forceLocale),
    description: buildLocalizedToolOptionalText(
      video.description,
      forceLocale,
    ),
  }));
  const hasDownloadPurchase = user
    ? isAiWorkflow
      ? Boolean(workflowVersionPurchase)
      : await prisma.toolPurchase
        .findUnique({
          where: { userId_toolId: { userId: user.id, toolId: tool.id } },
        })
        .then(Boolean)
    : false;
  const memberDownloadBlocked = getMemberDownloadDecision(memberOnly, memberHasAccess, hasDownloadPurchase) === "membership-required";
  const shouldShowPurchaseForm = !accountServiceCheckoutPaused && !memberOnly && !hasDownloadPurchase && hasStandalonePrice;
  const PurchaseFormTag = user ? "form" : "div";
  const purchaseReturnPath = resolveSafeReturnPath(
    `${buildCanonicalToolPath(tool, forceLocale)}#tool-purchase`,
    buildLocalePath("/software", forceLocale),
  );
  const purchaseLoginHref = `${buildLocalePath("/login", forceLocale)}?returnTo=${encodeURIComponent(purchaseReturnPath)}`;
  const downloadLinkContent = isAiWorkflow || memberDownloadBlocked ? "" : getDownloadLinkContent(effectiveDownloadFile);
  const hasDownloadLink = Boolean(effectiveDownloadFile?.id);
  const downloadRequiresPurchase = memberOnly || hasStandalonePrice;
  const publicLinks = isAiWorkflow ? [] : getPublicDownloadLinks(effectiveDownloadFile, downloadRequiresPurchase);
  const publicDownloadHrefs = new Map(publicLinks.map((href, index) => [href, `/api/tools/${encodeURIComponent(tool.id)}/public-download?index=${index}`]));
  const publicDownloadHref = publicLinks.length === 1 && downloadLinkContent.trim() === publicLinks[0] ? publicDownloadHrefs.get(publicLinks[0]) : null;
  const guestCanDownload = isAiWorkflow || publicLinks.length > 0;
  const managedDownload = Boolean(effectiveDownloadFile && effectiveDownloadFile.filePath !== downloadLinkContent);
  const canOpenDownloadEntry = isAiSkill || isAiWorkflow
    ? hasDownloadLink
    : managedDownload || canOpenProtectedDownloadEntry(downloadLinkContent);
  const revealMemberLinks = memberOnly && memberHasAccess && !hasDownloadPurchase && !canOpenDownloadEntry && !isAiWorkflow;
  const visibleDownloadLinkContent =
    isAiWorkflow
      ? forceLocale === "en"
        ? "The protected download button checks your access and creates a short-lived download link."
        : "下方下载按钮会先检查权限，再生成短时有效的下载链接。"
      : isAiSkill
      ? forceLocale === "en"
        ? "Use the protected download button below to get the current Skill package."
        : "请使用下方受保护的下载按钮获取当前 Skill 压缩包。"
      : managedDownload || (downloadRequiresPurchase && canOpenDownloadEntry)
        ? forceLocale === "en" ? "Use the download button below to get the file." : "请使用下方下载按钮获取文件。"
        : buildLocalizedToolOptionalText(downloadLinkContent, forceLocale, { allowUntranslated: true });
  const visibleDownloadFileName =
    buildLocalizedToolOptionalText(
      effectiveDownloadFile?.fileName,
      forceLocale,
    ) || td.noDownloadFileName;
  const showDownloadLinkArea = canShowDownloadLinkArea({
    hasDownloadLink: hasDownloadLink && !hasHowToDelivery,
    isDownloadPaid: downloadRequiresPurchase,
    hasDownloadPurchase: hasDownloadPurchase || memberHasAccess,
  }) && (Boolean(user) || guestCanDownload);
  const protectedDownloadHref = `/api/tools/${tool.id}/download`;
  const softwareDownloadCtaHref = resolveSoftwareDownloadCtaHref({
    hasDownloadLink,
    showDownloadLinkArea,
    isDownloadPaid: paidDownloadProduct,
    hasDownloadPurchase,
    protectedDownloadHref,
    publicDownloadHref,
  });
  const productActionHref = hasHowToDelivery
    ? paidDownloadProduct && !hasDownloadPurchase ? "#tool-purchase" : "#tool-how-to"
    : softwareDownloadCtaHref;
  const softwareDownloadCtaEvent =
    productActionHref === "#download-purchase" || (hasHowToDelivery && paidDownloadProduct && !hasDownloadPurchase)
      ? "product_purchase_cta_click"
      : "product_download_click";
  const related = await prisma.tool.findMany({
    where: { type: tool.type, status: "published", id: { not: tool.id } },
    include: {
      category: true,
      aiWorkflowCandidate: { select: { status: true, fileId: true } },
      priceSpecs: {
        where: { status: "active" },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      },
    },
    take: 3,
  });
  const workflowRepository = isAiWorkflow && tool.aiWorkflowCandidate
    ? normalizeGitHubRepositoryUrl(tool.aiWorkflowCandidate.repositoryUrl)
    : null;
  const workflowProjectType = projectTypeLabel(tool.aiWorkflowCandidate?.projectType, forceLocale);
  const workflowLinkOnlyReason = workflowLinkOnly
    ? workflowPackageAwaitingReview
      ? (forceLocale === "en" ? "The package is waiting for price review before downloads can be enabled." : "软件包正在等待价格审核，审核完成后才能开放下载。")
      : tool.aiWorkflowCandidate?.failureReason
      ? ({
        PACKAGE_LANGUAGE_UNSUPPORTED: forceLocale === "en" ? "This project language is outside the current package test flow." : "项目语言不在当前打包测试范围内。",
        NODE_MANIFEST_MISSING: forceLocale === "en" ? "A Node.js package manifest was not found." : "项目中没有找到 Node.js 配置文件。",
        NODE_MANIFEST_INVALID: forceLocale === "en" ? "The Node.js package manifest could not be read." : "项目中的 Node.js 配置文件格式无法读取。",
        NO_LOCKED_NODE_TEST_SUITE: forceLocale === "en" ? "A locked Node.js test suite was not available." : "项目没有可验证的 Node.js 测试流程。",
        ARCHIVE_SIZE_LIMIT: forceLocale === "en" ? "The source archive exceeds the package size limit." : "项目源码压缩包超过本站打包大小限制。",
        ARCHIVE_FILE_LIMIT: forceLocale === "en" ? "The source archive contains too many files to package." : "项目文件数量超过本站打包限制。",
        ARCHIVE_FILE_TOO_LARGE: forceLocale === "en" ? "A source file exceeds the package file size limit." : "项目中的单个文件超过本站打包限制。",
        ARCHIVE_EXPANSION_LIMIT: forceLocale === "en" ? "The expanded source exceeds the package size limit." : "项目解压后的体积超过本站打包限制。",
        UNSUPPORTED_GIT_LFS: forceLocale === "en" ? "The source uses Git LFS, which this package flow cannot deliver." : "项目使用 Git LFS，当前打包流程无法交付。",
        UNSUPPORTED_SUBMODULES: forceLocale === "en" ? "The source uses submodules, which this package flow cannot deliver." : "项目使用子模块，当前打包流程无法交付。",
        CANDIDATE_TEST_FAILED: forceLocale === "en" ? "The project's automated test did not pass in the isolated run." : "项目未通过本站隔离环境中的自动测试。",
        PACKAGE_SIZE_LIMIT: forceLocale === "en" ? "The prepared package exceeds the package size limit." : "整理后的压缩包超过本站限制。",
        PACKAGE_FILE_TOO_LARGE: forceLocale === "en" ? "A packaged file exceeds the file size limit." : "压缩包中有文件超过大小限制。",
        CODEX_DRAFT_UNAVAILABLE: forceLocale === "en" ? "A download product description could not be prepared." : "下载版的整理说明暂未生成。",
        CODEX_DRAFT_INVALID: forceLocale === "en" ? "The download product description could not be verified." : "下载版的整理说明未能通过格式核验。",
      } as Record<string, string>)[tool.aiWorkflowCandidate.failureReason] ?? (forceLocale === "en" ? "This item is available as an upstream repository link only." : "该项目目前仅提供原仓库链接。")
      : (forceLocale === "en" ? "No ENHE download package is currently available." : "本站目前没有可下载的软件包。")
    : null;
  const hasTutorialSection = isSkillLearning || visibleTutorials.length > 0;
  const supportEmail = td.supportEmailValue;
  const publicChangelogFallback =
    forceLocale === "en"
      ? "Important version notes will be added when availability, delivery details, or usage guidance changes. Review the current page information before purchase or use."
      : "当版本、交付说明或使用建议发生变化时，ENHE AI 会在这里同步重要更新。使用或购买前，请以当前页面说明为准。";
  const publicFaqFallback =
    forceLocale === "en"
      ? "Before using this page, review the suitable scenario, delivery boundary, platform rules, and support contact. ENHE AI will continue adding common questions as the page evolves."
      : "使用前请先确认适用场景、交付边界、平台规则和支持方式；页面会随产品与课程内容持续补充常见问题。";
  const freeDownloadButtonLabel = t.toolCard.getFreeTool;
  const membershipDownloadLabel = forceLocale === "en" ? "Members-only download" : "会员专享下载";
  const downloadButtonLabel = memberOnly ? membershipDownloadLabel : getDownloadCtaLabel({
    locale: forceLocale,
    isPaid: paidDownloadProduct,
    hasPurchase: hasDownloadPurchase,
    isLoggedIn: Boolean(user),
    hasPublicDirectDownload: guestCanDownload,
  });
  const priceSpecHelpId = "tool-purchase-price-spec-help";
  const paymentMethodLabelId = "tool-purchase-payment-method-label";
  const paymentMethodHelpId = "tool-purchase-payment-method-help";
  const commentHelpId = "tool-comment-help";
  const workflowDeliveryCopy = getWorkflowDeliveryCopy(forceLocale);
  const purchaseButtonLabel = memberOnly ? membershipDownloadLabel : workflowLinkOnly
    ? workflowDeliveryCopy.originalProject
    : accountServiceCheckoutPaused
    ? forceLocale === "en" ? "Contact support" : "咨询服务"
    : isAccountService
    ? td.buyService
    : paidSkillCourse
      ? td.buyCourse.replace("{price}", Number(servicePrice).toFixed(2))
      : isFreeSkillCourse
        ? t.toolCard.getFreeTool
        : servicePrice > 0
          ? td.buyDownload.replace("{price}", Number(servicePrice).toFixed(2))
          : freeDownloadButtonLabel;
  const showMobilePurchaseBar = !accountServiceCheckoutPaused && (
    shouldShowPurchaseForm || memberOnly || hasDownloadPurchase || isFreeSkillCourse ||
    (isDownloadProduct && (hasDownloadLink || hasHowToDelivery || Boolean(workflowLinkOnly && workflowRepository)))
  );
  const mobilePurchaseAction = memberDownloadBlocked
    ? forceLocale === "en" ? "View membership access" : "查看会员获取方式"
    : shouldShowPurchaseForm
      ? forceLocale === "en" ? "View purchase options" : "查看购买方案"
      : forceLocale === "en" ? "View access options" : "查看获取方式";
  const mobilePurchaseSummary = memberOnly ? membershipDownloadLabel
    : shouldShowPurchaseForm && servicePrice > 0 && localizedPriceSpecs.length <= 1
      ? `¥${servicePrice.toFixed(2)}`
      : localizedTool.primaryName;
  const checkoutButtonLabel = forceLocale === "en" ? "Click to purchase" : "点击购买";
  const workflowDetailsTitle = forceLocale === "en" ? "Project details" : "项目详情";
  const introTitle = getToolOverviewHeading(tool.type, forceLocale);
  const productImagesIntro = isAccountService
    ? td.serviceProductImagesIntro
    : td.productImagesIntro;
  const schemaType =
    isDownloadProduct
      ? "SoftwareApplication"
      : tool.type === "online"
        ? "Service"
        : "Course";
  const schemaPrice = resolveToolDetailSchemaPrice({
    toolType: tool.type,
    isDownloadPaid: tool.isDownloadPaid,
    servicePrice,
  });
  const baseListingPath =
    tool.type === "ai_model"
      ? buildLocalePath("/ai-models", forceLocale)
      : tool.type === "comfyui_workflow"
        ? buildLocalePath("/comfyui-workflows", forceLocale)
      : tool.type === "software"
      ? buildLocalePath("/software", forceLocale)
      : tool.type === "ai_workflow"
        ? buildLocalePath("/ai-workflows", forceLocale)
      : tool.type === "ai_skill"
        ? buildLocalePath("/ai-skills", forceLocale)
      : tool.type === "online"
        ? buildLocalePath("/account-services", forceLocale)
        : buildLocalePath("/skill-learning", forceLocale);
  const breadcrumbSchema = buildBreadcrumbSchema({
    schemaType: "BreadcrumbList",
    items: [
      { name: t.nav.home, path: buildLocalePath("/", forceLocale) },
      {
        name:
          tool.type === "ai_model"
            ? forceLocale === "en" ? "Local AI Models" : "本地部署 AI 模型"
            : tool.type === "comfyui_workflow"
              ? forceLocale === "en" ? "ComfyUI Workflows" : "ComfyUI 工作流"
            : tool.type === "software"
            ? t.listing.softwareTitle
            : tool.type === "ai_workflow"
              ? (forceLocale === "en" ? "Projects & Resources" : "项目与资料")
            : tool.type === "ai_skill"
              ? t.listing.aiSkillTitle
            : tool.type === "online"
              ? t.listing.onlineTitle
              : t.listing.skillLearningTitle,
        path: baseListingPath,
      },
      {
        name: localizedTool.primaryName,
        path: buildCanonicalToolPath(tool, forceLocale),
      },
    ],
  });
  const aggregateRating = null;
  const schemaContent = {
    faq: visibleFaqPreview.map((item) => ({
      question: item.question,
      answer: item.answer,
    })),
    aggregateRating,
  };
  const faqSchema = schemaContent.faq.length
    ? buildFaqSchema({ items: schemaContent.faq })
    : null;
  const rawToolStructuredData = workflowLinkOnly || memberOnly || accountServiceCheckoutPaused ? null : buildToolStructuredData({
    schemaType,
    name: localizedTool.primaryName,
    description: buildToolMetaDescription({
      name: localizedTool.primaryName,
      englishName: forceLocale === "en" ? null : tool.englishName,
      description: localizedSummary,
      locale: forceLocale,
      brand: t.brand,
      type:
        tool.type === "online"
          ? "online"
          : tool.type === "skill_learning"
            ? "skill_learning"
            : tool.type === "ai_skill"
              ? "ai_skill"
            : "software",
    }),
    url: buildCanonicalToolPath(tool, forceLocale),
    image: coverImage,
    category: localizedCategoryName,
    operatingSystem: localizedSystemRequirement ?? null,
    locale: forceLocale === "en" ? "en-US" : "zh-CN",
    price: schemaPrice,
    softwareVersion: tool.version ?? null,
    priceSpecs: localizedPriceSpecs.map((spec) => ({
      name: spec.localizedName,
      price: Number(spec.price),
    })),
    aggregateRating: schemaContent.aggregateRating,
  });
  const toolStructuredData =
    !rawToolStructuredData
      ? null
      : schemaType === "SoftwareApplication"
      ? rawToolStructuredData
      : {
          ...rawToolStructuredData,
          provider: enheOrganizationReference,
        };
  const rawProductStructuredData =
    isDownloadProduct && !workflowLinkOnly && !memberOnly
      ? buildProductStructuredData({
          name: localizedTool.primaryName,
          description: localizedSummary,
          url: buildCanonicalToolPath(tool, forceLocale),
          image: coverImage,
          brand: t.brand,
          category: localizedCategoryName,
          price: schemaPrice,
          priceSpecs: localizedPriceSpecs.map((spec) => ({
            name: spec.localizedName,
            price: Number(spec.price),
          })),
        })
      : null;
  const productStructuredData =
    rawProductStructuredData && schemaPrice === 0
      ? {
          ...rawProductStructuredData,
          offers: buildFreeToolDetailOffer(rawProductStructuredData.url),
        }
      : rawProductStructuredData;
  // Service schemas can emit hasOfferCatalog, and course schemas can emit CourseInstance when the tool data supports them.
  const faqSection = (
    <section
      id="tool-faq"
      className="tool-detail-faq-card glass scroll-mt-24 rounded-2xl p-7"
    >
      <SectionTitle title={td.faqTitle} />
      <div className="mt-5 grid gap-3">
        {visibleFaqPreview.length ? (
          visibleFaqPreview.map((faq) => (
            <details
              key={faq.id}
              className="rounded-2xl border border-white/10 bg-white/8 p-5"
            >
              <summary className="cursor-pointer list-none font-semibold text-[#F6FAFF] [&::-webkit-details-marker]:hidden">
                {faq.question}
              </summary>
              <p className="mt-3 enhe-authored-text whitespace-pre-wrap text-sm leading-7 text-[#8F9DB2]">
                {faq.answer}
              </p>
            </details>
          ))
        ) : (
          <p className="rounded-2xl border border-white/10 bg-white/8 p-5 text-sm leading-6 text-[#8F9DB2]">
            {publicFaqFallback}
          </p>
        )}
      </div>
    </section>
  );
  const detailNavItems = [
    { href: "#tool-purchase", label: purchaseButtonLabel },
    ...(isAiWorkflow
      ? [{ href: "#workflow-source", label: workflowDetailsTitle }]
      : []),
    { href: "#tool-product-description", label: introTitle },
    ...(hasHowToDelivery
      ? [{ href: "#tool-how-to", label: forceLocale === "en" ? "How to use" : "如何使用" }]
      : []),
    ...(hasTutorialSection
      ? [
          {
            href: "#tool-tutorials",
            label: isSkillLearning ? td.courseContentTitle : td.tutorialsTitle,
          },
        ]
      : []),
    ...(!isAiWorkflow ? [{ href: "#tool-faq", label: td.faqTitle }] : []),
    { href: "#tool-related", label: td.relatedTitle },
    ...(isAiWorkflow ? [{ href: "#tool-faq", label: td.faqTitle }] : []),
  ];

  return (
    <Container className="tool-detail-page py-14">
      <StructuredData
        data={[
          breadcrumbSchema,
          ...(toolStructuredData ? [toolStructuredData] : []),
          ...(productStructuredData ? [productStructuredData] : []),
          ...(faqSchema ? [faqSchema] : []),
        ]}
      />
      <main>
        <section className="glass overflow-hidden rounded-[2rem] p-4 md:p-6 lg:p-8">
          <div className="tool-detail-hero-stack">
            {coverImage ? <div className="tool-detail-cover-frame relative overflow-hidden rounded-[1.75rem] border border-[rgba(210,230,255,0.16)] bg-[#07101E]">
              <div className="relative aspect-[16/9]">
                {isAiWorkflow ? (
                  <AiWorkflowCoverImage
                    coverImage={tool.coverImage}
                    slug={tool.slug}
                    alt={localizedTool.primaryName}
                    fill
                    className="content-thumbnail-outline object-contain"
                    sizes="(min-width: 1024px) 1120px, 100vw"
                    priority
                    fetchPriority="high"
                    unoptimized
                  />
                ) : (
                  <Image
                    src={coverImage}
                    alt={localizedTool.primaryName}
                    fill
                    className="content-thumbnail-outline object-contain"
                    sizes="(min-width: 1024px) 1120px, 100vw"
                    priority
                    fetchPriority="high"
                    unoptimized
                  />
                )}
              </div>
            </div> : null}

            <div className="tool-detail-summary">
              <div className="flex flex-wrap gap-2">
                {Array.from(categoryAndType, (label) => <Badge key={label}>{label}</Badge>)}
                <Badge
                  className={
                    paidSkillCourse ||
                    (isDownloadProduct && tool.isDownloadPaid) ||
                    (isAccountService && servicePrice > 0)
                      ? "text-[#FFB86B]"
                      : "text-[#5EF1C7]"
                  }
                >
                  {accountServiceCheckoutPaused ? (forceLocale === "en" ? "Consultation" : "订阅咨询") : memberOnly ? membershipDownloadLabel : workflowLinkOnly
                    ? forceLocale === "en" ? "Source project · deployment required" : "源码项目 · 需自行部署"
                    : paidSkillCourse
                    ? forceLocale === "en" ? "Paid course" : "付费课程"
                    : tool.type === "ai_model" && tool.isDownloadPaid
                      ? forceLocale === "en" ? "Paid local model" : "付费本地模型"
                    : tool.type === "comfyui_workflow" && tool.isDownloadPaid
                      ? forceLocale === "en" ? "Paid ComfyUI workflow" : "付费 ComfyUI 工作流"
                    : tool.type === "software" && tool.isDownloadPaid
                      ? forceLocale === "en" ? "Paid software" : "收费软件"
                      : paidAiSkill
                        ? forceLocale === "en" ? "Paid AI Skill" : "收费 AI Skill"
                      : isAccountService && servicePrice > 0
                        ? forceLocale === "en" ? "Paid service" : "收费服务"
                        : td.free}
                </Badge>
                {localizedTagItems.map((tag) => (
                  <Badge key={tag.id} className="text-[var(--marketing-accent)]">
                    {tag.name}
                  </Badge>
                ))}
              </div>
              {!isAiWorkflow ? (
                <p className="mt-5 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--marketing-accent)]">
                  {td.coverLabel}
                </p>
              ) : null}
              <h1 className="mt-5 break-words text-4xl font-semibold leading-tight text-[#F6FAFF] md:text-5xl">
                {localizedTool.primaryName}
              </h1>
              {isDownloadProduct ? (
                <div className="mt-4 flex flex-wrap items-center gap-3" aria-label={forceLocale === "en" ? "Product access" : "产品获取方式"}>
                  {paidDownloadProduct && !hasDownloadPurchase ? <strong>¥{servicePrice.toFixed(2)}</strong> : null}
                  <ButtonLink
                    href="#tool-purchase"
                    data-analytics-event={paidDownloadProduct && !hasDownloadPurchase ? "product_purchase_cta_click" : undefined}
                    data-analytics-entity-type="tool"
                    data-analytics-entity-id={tool.id}
                  >
                    {forceLocale === "en"
                      ? memberDownloadBlocked ? "Membership access" : paidDownloadProduct && !hasDownloadPurchase ? "View purchase options" : "View access options"
                      : memberDownloadBlocked ? "查看会员获取方式" : paidDownloadProduct && !hasDownloadPurchase ? "查看购买方案" : "查看获取方式"}
                  </ButtonLink>
                  <Link href={workflowLinkOnly ? "#workflow-source" : "#tool-requirements"} className="text-sm text-[var(--marketing-accent)] underline underline-offset-4">
                    {forceLocale === "en" ? "Check requirements" : "核对运行要求"}
                  </Link>
                </div>
              ) : null}
              {shouldShowSecondaryName ? (
                <p className="mt-3 text-lg font-medium tracking-wide text-[var(--marketing-accent)] md:text-xl">
                  {localizedTool.secondaryName}
                </p>
              ) : null}
              <p className="enhe-authored-text whitespace-pre-wrap break-words mt-5 max-w-3xl text-base leading-8 text-[#8F9DB2] md:text-lg">
                {localizedSummary}
              </p>
              {localizedValue && localizedValue !== localizedSummary.trim() ? (
                <p className="enhe-authored-text mt-2 max-w-3xl whitespace-pre-wrap break-words text-base leading-8 md:text-lg">
                  <strong className="text-[var(--marketing-accent)]">{t.toolCard.valuePrefix}{forceLocale === "en" ? ": " : "："}</strong>
                  <EmojiText text={localizedValue} />
                </p>
              ) : null}
            </div>

            <div className="tool-detail-main-content flex min-w-0 flex-col gap-7">
              <div className={`tool-detail-product-layout${creatorProfile ? " has-creator" : ""}`}>
                <div className="tool-detail-product-main">
                <div className="tool-detail-facts-grid has-refund">
                  {isAccountService ? (
                    <>
                      <Info
                        label={td.servicePrice}
                        value={
                          accountServiceCheckoutPaused
                            ? (forceLocale === "en" ? "Under review" : "方案复核中")
                            : servicePrice > 0 ? `¥${servicePrice.toFixed(2)}` : td.free
                        }
                      />
                      <Info
                        label={td.serviceType}
                        value={accountServiceCheckoutPaused ? (forceLocale === "en" ? "Consultation" : "订阅咨询") : localizedCategoryName ?? td.uncategorized}
                      />
                      {visibleUsageMetric ? (
                        <Info
                          label={td.usageCount}
                          value={String(visibleUsageMetric.count)}
                          numeric
                        />
                      ) : null}
                      <Info label={td.supportEmail} value={supportEmail} />
                      {refundPolicyCard}
                    </>
                  ) : (
                    <>
                      {workflowLinkOnly ? (
                        <>
                          <Info
                            label={forceLocale === "en" ? "Delivery" : "获取方式"}
                            value={workflowDeliveryCopy.delivery}
                          />
                          <Info
                            label={forceLocale === "en" ? "Project language" : "项目语言"}
                            value={localizedSystemRequirement || (forceLocale === "en" ? "Not recorded" : "未记录")}
                          />
                        </>
                      ) : null}
                      {tool.supportedAgents.length ? (
                        <SupportedAgentsCard agents={tool.supportedAgents} locale={forceLocale} />
                      ) : null}
                      {isDownloadProduct && !workflowLinkOnly ? (
                        <div id="tool-requirements" className="grid min-w-0 gap-3 scroll-mt-24">
                          <Info
                            label={forceLocale === "en" ? "Publisher's system requirements" : "发布者填写的运行要求"}
                            value={localizedSystemRequirement?.trim() || (forceLocale === "en" ? "Contact support to check compatibility" : "请联系客服确认适配条件")}
                          />
                        </div>
                      ) : null}
                      {isDownloadProduct && tool.securityReviewedAt ? (
                        <div className="product-safety-info-card">
                          <p className="text-xs text-[#8F9DB2]">{forceLocale === "en" ? "TRUST & SAFETY" : "信任与安全"}</p>
                          <div className="product-safety-info-heading">
                            <ShieldCheck size={20} aria-hidden="true" className="product-safety-info-icon" />
                            <strong>{forceLocale === "en" ? "Review record" : "检查记录"}</strong>
                          </div>
                          <p className="product-safety-info-date">
                            {forceLocale === "en" ? "Date recorded by an ENHE AI admin: " : "ENHE AI 管理员记录日期："}
                            {tool.securityReviewedAt.toLocaleDateString(forceLocale === "en" ? "en-US" : "zh-CN", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Shanghai" })}
                            {forceLocale === "en" ? "." : "。"}
                          </p>
                          <p className="product-safety-info-note">
                            {forceLocale === "en"
                              ? "Only the date was recorded. The reviewed version, checks performed and results were not recorded. Verify the source and requirements before installing."
                              : "这条记录仅含日期，未记录检查版本、项目或结果。安装前请核对文件来源和系统要求。"}
                          </p>
                        </div>
                      ) : null}
                      {refundPolicyCard}
                      {visibleUsageMetric ? (
                        <Info
                          label={td.usageCount}
                          value={String(visibleUsageMetric.count)}
                          numeric
                        />
                      ) : null}
                    </>
                  )}
                </div>

                <div className="tool-detail-purchase-content">
                  {isAiWorkflow && !memberDownloadBlocked && tool.aiWorkflowCandidate?.status === "published" ? (
                    <p className="mt-3 text-xs leading-5 text-[#8F9DB2]">
                      {forceLocale === "en"
                        ? "This is an upstream source snapshot at a fixed commit, separate from any ENHE package."
                        : "这是固定提交的上游源码快照，与 ENHE 交付包分开提供。"}
                    </p>
                  ) : null}

                  {localizedPriceSpecs.length &&
                  !shouldShowPurchaseForm &&
                  (isAccountService ||
                    hasDownloadPurchase ||
                    !tool.isDownloadPaid) ? (
                    <div className="mt-6 grid gap-3 sm:grid-cols-2">
                      {localizedPriceSpecs.map((spec) => (
                        <div
                          key={spec.id}
                          className="rounded-2xl border border-white/10 bg-white/8 p-4"
                        >
                          <p className="text-sm font-semibold text-[#F6FAFF]">
                            {spec.localizedName}
                          </p>
                          <p className="mt-2 text-xl font-semibold text-[#FFB86B]">
                            ¥{Number(spec.price).toFixed(2)}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div
                    id="tool-purchase"
                    className="tool-detail-purchase-panel scroll-mt-24 mt-7 flex flex-wrap gap-3"
                  >
                    {accountServiceCheckoutPaused && !hasDownloadPurchase ? (
                      <div className="grid gap-3">
                        <p role="status">{forceLocale === "en"
                          ? "New orders are paused while ENHE verifies the service and delivery terms. For an existing order, use the order details or contact support."
                          : "正在复核服务范围与交付条件，暂停接受新订单。已有订单请查看订单详情或联系客服。"}</p>
                        <ButtonLink href={buildLocalePath("/about", forceLocale) + "#faq-contact"}>
                          {forceLocale === "en" ? "Contact support" : "联系支持"}
                        </ButtonLink>
                      </div>
                    ) : memberDownloadBlocked ? (
                      <MembershipDownloadGate locale={forceLocale} productId={tool.id} className="tool-download-button" />
                    ) : workflowLinkOnly && !hasHowToDelivery ? workflowRepository ? (
                      <ButtonLink
                        href={workflowRepository.url}
                        target="_blank"
                        rel="nofollow noopener noreferrer"
                        data-analytics-event="product_use_cta_click"
                        data-analytics-entity-type="tool"
                        data-analytics-entity-id={tool.id}
                      >
                        {purchaseButtonLabel}
                      </ButtonLink>
                    ) : (
                      <p role="status" className="text-sm text-[#FFB86B]">
                        {forceLocale === "en" ? "The GitHub repository link is unavailable." : "原仓库链接暂时不可用。"}
                      </p>
                    ) : shouldShowPurchaseForm ? (
                      <PurchaseFormTag
                        id={
                          isAccountService
                            ? "service-purchase"
                            : "download-purchase"
                        }
                        action={user ? createSoftwareDownloadOrderAction : undefined}
                        className="grid w-full gap-4"
                        data-analytics-event={user ? "begin_checkout" : undefined}
                        data-analytics-entity-type="tool"
                        data-analytics-entity-id={tool.id}
                      >
                        <input type="hidden" name="toolId" value={tool.id} />
                        {localizedPriceSpecs.length ? (
                          <fieldset
                            aria-describedby={priceSpecHelpId}
                            className="grid gap-3"
                          >
                            <legend className="text-sm font-semibold text-[#F6FAFF]">
                              {forceLocale === "en" ? "Choose an offer" : "选择购买方案"}
                            </legend>
                            <p
                              id={priceSpecHelpId}
                              className="text-xs leading-5 text-[#8F9DB2]"
                            >
                              {forceLocale === "en"
                                ? "Select one offer before generating the payment QR code. The selected offer controls the order amount."
                                : "生成支付二维码前请选择一个方案，订单金额以所选方案为准。"}
                            </p>
                            <div className="tool-detail-price-options grid gap-3 sm:grid-cols-2">
                              {localizedPriceSpecs.map((spec, index) => (
                                <label
                                  key={spec.id}
                                className="tool-price-option group flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-white/12 bg-white/8 p-4 text-sm transition-[background-color,border-color] hover:border-[var(--marketing-accent)]/45 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--marketing-accent)] has-[:checked]:border-[var(--marketing-accent)]/70 has-[:checked]:bg-[var(--marketing-accent)]/12"
                                >
                                  <span>
                                    <span className="block font-semibold text-[#F6FAFF]">
                                      {spec.localizedName}
                                    </span>
                                    <span className="mt-1 block text-[#FFB86B]">
                                      ¥{Number(spec.price).toFixed(2)}
                                    </span>
                                  </span>
                                  <input
                                    name="priceSpecId"
                                    type="radio"
                                    value={spec.id}
                                    defaultChecked={index === 0}
                                    required={index === 0}
                                    aria-describedby={priceSpecHelpId}
                                    aria-label={`${spec.localizedName} ¥${Number(spec.price).toFixed(2)}`}
                                    title={
                                      forceLocale === "en"
                                        ? "Choose this purchase offer"
                                        : "选择此购买方案"
                                    }
                                    className="tool-price-radio"
                                  />
                                </label>
                              ))}
                            </div>
                          </fieldset>
                        ) : null}
                        <div className="tool-detail-payment-method-grid grid gap-3">
                          <div className="tool-detail-payment-method-control">
                            <label
                              id={paymentMethodLabelId}
                              htmlFor="tool-purchase-payment-method"
                              className="block text-sm font-semibold text-[#F6FAFF]"
                            >
                              {forceLocale === "en" ? "Payment method" : "支付方式"}
                            </label>
                            <select
                              id="tool-purchase-payment-method"
                              name="paymentMethod"
                              defaultValue="wechat"
                              required
                              aria-labelledby={paymentMethodLabelId}
                              aria-describedby={paymentMethodHelpId}
                              title={
                                forceLocale === "en"
                                  ? "Choose a payment method"
                                  : "请选择支付方式"
                              }
                              className="mt-2 w-full rounded-full border border-white/12 bg-[#07101E] px-4 py-3 text-sm text-[#F6FAFF]"
                            >
                              <option value="alipay">{td.alipay}</option>
                              <option value="wechat">{td.wechat}</option>
                            </select>
                            <p
                              id={paymentMethodHelpId}
                              className="tool-detail-payment-help mt-2 text-xs leading-5 text-[#8F9DB2]"
                            >
                              {isDownloadProduct
                                ? forceLocale === "en"
                                  ? "Choose a payment method. After payment, this product's download link will unlock automatically."
                                  : "选择支付方式，支付成功后系统会自动解锁该工具的下载链接内容。"
                                : forceLocale === "en"
                                  ? "Choose the method you will use on the payment page."
                                  : "请选择后续付款页面实际使用的支付方式。"}
                            </p>
                          </div>
                          {user ? (
                            <FormSubmitButton
                              className="tool-detail-purchase-submit"
                              data-analytics-event="product_purchase_cta_click"
                              data-analytics-entity-type="tool"
                              data-analytics-entity-id={tool.id}
                              pendingLabel={
                                forceLocale === "en"
                                  ? "Generating payment QR..."
                                  : "生成支付二维码中..."
                              }
                            >
                              {checkoutButtonLabel}
                            </FormSubmitButton>
                          ) : (
                            <ButtonLink
                              href={purchaseLoginHref}
                              className="tool-detail-purchase-submit"
                              data-analytics-event="product_purchase_cta_click"
                              data-analytics-entity-type="tool"
                              data-analytics-entity-id={tool.id}
                            >
                              {checkoutButtonLabel}
                            </ButtonLink>
                          )}
                        </div>
                      </PurchaseFormTag>
                    ) : isDownloadProduct ? (
                      <Button asChild className="cursor-target tool-download-button h-auto min-h-11 rounded-full px-5 py-3 font-bold">
                        <a
                          href={productActionHref}
                          data-no-card-glow
                          data-analytics-event={softwareDownloadCtaEvent}
                          data-analytics-entity-type="tool"
                          data-analytics-entity-id={tool.id}
                        >
                          {hasHowToDelivery
                            ? forceLocale === "en"
                              ? paidDownloadProduct && !hasDownloadPurchase ? "Purchase to continue" : "View how to use"
                              : paidDownloadProduct && !hasDownloadPurchase ? "前往购买" : "查看如何使用"
                            : paidDownloadProduct && hasDownloadPurchase
                              ? isAiSkill ? td.downloadSkill : td.downloadSoftware
                              : downloadButtonLabel}
                        </a>
                      </Button>
                    ) : (
                      <ButtonLink
                        href={
                          tool.onlineUrl
                            ? `/api/tools/${tool.id}/use`
                            : "#tool-product-description"
                        }
                        data-analytics-event="product_use_cta_click"
                        data-analytics-entity-type="tool"
                        data-analytics-entity-id={tool.id}
                      >
                        {isFreeSkillCourse
                          ? t.toolCard.getFreeTool
                          : td.useOnline}
                      </ButtonLink>
                    )}
                    {isAiWorkflow && !memberDownloadBlocked && tool.aiWorkflowCandidate?.status === "published" ? (
                      <ButtonLink
                        href={`/api/ai-workflows/${encodeURIComponent(tool.slug)}/source-archive`}
                        prefetch={false}
                        warmup={false}
                        className="tool-download-button w-fit self-start"
                        data-analytics-event="workflow_source_archive_download"
                        data-analytics-entity-type="tool"
                        data-analytics-entity-id={tool.id}
                      >
                        {workflowDeliveryCopy.sourceArchive}
                      </ButtonLink>
                    ) : null}
                  </div>

                  {workflowLinkOnly ? (
                    <p className="mt-3 text-sm leading-6 text-[#8F9DB2]">
                      {workflowDeliveryCopy.noVerifiedInstaller}
                    </p>
                  ) : null}

                  {isDownloadProduct && !memberOnly && tool.isDownloadPaid && !shouldShowPurchaseForm ? (
                    <p className="mt-4 text-sm leading-6 text-[#FFB86B]">
                      {isAiSkill
                        ? forceLocale === "en"
                          ? "This AI Skill is a paid ZIP package. Successful payment unlocks its protected download entry."
                          : "该 AI Skill 为收费 ZIP 交付包，支付成功后系统会自动解锁受保护的下载入口。"
                        : forceLocale === "en"
                          ? "This software is a paid download. Successful payment automatically unlocks this tool's download-link content."
                          : "该软件为收费下载，支付成功后系统会自动解锁该工具的下载链接内容。"}
                    </p>
                  ) : isPurchasableAccountService && !accountServiceCheckoutPaused ? (
                    <p className="mt-4 text-sm leading-6 text-[#FFB86B]">
                      {forceLocale === "en"
                        ? "This account service requires purchase. Successful payment automatically unlocks this service for your account."
                        : "该账号服务为付费服务，支付成功后系统会自动解锁该服务的使用权限。"}
                    </p>
                  ) : null}
                  {isDownloadProduct && (hasDownloadPurchase || memberHasAccess) ? (
                    <p className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm text-[var(--marketing-accent)]">
                      <Link className="underline underline-offset-4" href={hasHowToDelivery ? "#tool-how-to" : "#tool-product-description"}>
                        {forceLocale === "en" ? "Open setup and usage notes" : "查看安装与使用说明"}
                      </Link>
                      <Link className="underline underline-offset-4" href={creatorProfile ? "#tool-support" : buildLocalePath("/about", forceLocale) + "#faq-contact"}>
                        {forceLocale === "en" ? "Get help with setup" : "安装遇到问题"}
                      </Link>
                    </p>
                  ) : null}
                </div>
              </div>
              {creatorProfile ? (
                <aside id="tool-support" className="creator-profile-card scroll-mt-24" aria-label={forceLocale === "en" ? "Creator information" : "创作者信息"}>
                  <p className="creator-profile-eyebrow">{forceLocale === "en" ? "Creator" : "创作者"}</p>
                  <div className="creator-profile-content">
                    <div className="creator-profile-author">
                      <div className="creator-profile-identity">
                        <UserAvatar
                          src={creatorProfile.avatarSrc}
                          alt={creatorProfile.creator.nickname?.trim() || (forceLocale === "en" ? "ENHE creator" : "ENHE 创作者")}
                          fallbackSeed={creatorProfile.creator.id}
                          size={48}
                          className="creator-profile-avatar"
                        />
                        <div className="min-w-0">
                          <p className="creator-profile-name">{creatorProfile.creator.nickname?.trim() || (forceLocale === "en" ? "ENHE creator" : "ENHE 创作者")}</p>
                          {creatorProfile.ratingAverage !== null && creatorProfile.ratingCount > 0 ? (
                            <p className="creator-profile-rating" aria-label={forceLocale === "en" ? "Creator's products rating" : "创作者作品综合评分"}>
                              <Star size={16} fill="currentColor" aria-hidden="true" />
                              <span>{creatorProfile.ratingAverage.toFixed(1)}</span>
                              <span className="creator-profile-rating-count">{forceLocale === "en" ? `${creatorProfile.ratingCount} product ratings` : `${creatorProfile.ratingCount} 条作品评分`}</span>
                            </p>
                          ) : (
                            <p className="creator-profile-rating-empty">{forceLocale === "en" ? "No ratings yet" : "暂无评分"}</p>
                          )}
                        </div>
                      </div>
                      <p className="creator-profile-bio">
                        {creatorProfile.creator.creatorBio?.trim() || (forceLocale === "en" ? "The creator has not added a bio yet." : "创作者暂未填写个人简介。")}
                      </p>
                      <CreatorContactForm
                        creatorId={creatorProfile.creator.id}
                        currentUserId={user?.id ?? null}
                        toolId={tool.id}
                        returnTo={buildCanonicalToolPath(tool, forceLocale)}
                        locale={forceLocale}
                      />
                    </div>
                    <div className="creator-profile-work-list">
                      <p className="creator-profile-products">
                        {forceLocale === "en"
                          ? `${creatorProfile.productCount} published works`
                          : `共 ${creatorProfile.productCount} 个已发布作品`}
                      </p>
                      {creatorProfile.latestProducts.length ? (
                        <ul>
                          {creatorProfile.latestProducts.map((work) => (
                            <li key={work.id}>
                              <Link href={buildCanonicalToolPath(work, forceLocale)}>
                                {resolveLocalizedToolIdentity(work, forceLocale).primaryName}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="creator-profile-no-works">
                          {forceLocale === "en" ? "No published works yet." : "暂无已发布作品。"}
                        </p>
                      )}
                    </div>
                  </div>
                </aside>
              ) : null}
              </div>

            </div>
          </div>
        </section>

        {showMobilePurchaseBar ? (
          <MobilePurchaseBar className="tool-detail-mobile-purchase-bar" aria-label={forceLocale === "en" ? "Product purchase and access" : "商品购买与获取"}>
            <div className="tool-detail-mobile-purchase-inner">
              <span className="tool-detail-mobile-purchase-summary">{mobilePurchaseSummary}</span>
              <ButtonLink
                className="tool-detail-mobile-purchase-action"
                href="#tool-purchase"
                data-analytics-event={shouldShowPurchaseForm ? "product_purchase_cta_click" : undefined}
                data-analytics-entity-type="tool"
                data-analytics-entity-id={tool.id}
              >
                {mobilePurchaseAction}
              </ButtonLink>
            </div>
          </MobilePurchaseBar>
        ) : null}

        <nav className="tool-detail-mobile-toc" aria-label="Product detail sections">
          {detailNavItems.map((item) => (
            <Link key={item.href} href={item.href}>
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="mt-10 space-y-10">
          {isAiWorkflow && tool.aiWorkflowCandidate ? (
            <>
              <section id="workflow-source" className="glass scroll-mt-24 rounded-2xl p-7">
                <SectionTitle
                  title={workflowDetailsTitle}
                  intro={forceLocale === "en"
                    ? "This workflow comes from a GitHub repository. Review the delivery and verification status below before using it."
                    : "工作流来源于 GitHub仓库；使用前请查看下方的获取方式和核验状态。"}
                />
                <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  <Info label={forceLocale === "en" ? "Application area" : "应用方向"} value={tool.aiWorkflowCandidate.topic ? resolveAiWorkflowTopicLabel(tool.aiWorkflowCandidate.topic, forceLocale) || "-" : "-"} />
                  <Info label={forceLocale === "en" ? "Project type" : "项目类型"} value={workflowProjectType} />
                  <Info label={forceLocale === "en" ? "License" : "开源许可证"} value={tool.aiWorkflowCandidate.licenseSpdx || (forceLocale === "en" ? "Not provided" : "未提供")} />
                  <Info label={workflowLinkOnly ? (forceLocale === "en" ? "Delivery" : "获取方式") : (forceLocale === "en" ? "Package version" : "交付版本")} value={workflowLinkOnly ? workflowDeliveryCopy.delivery : tool.aiWorkflowCandidate.packageVersion || tool.version || "-"} />
                  <Info label={workflowLinkOnly ? (forceLocale === "en" ? "GitHub stars" : "GitHub 星标") : (forceLocale === "en" ? "Package size" : "压缩包大小")} value={workflowLinkOnly ? `${(tool.aiWorkflowCandidate.githubStars ?? 0).toLocaleString()} · ${tool.aiWorkflowCandidate.starsUpdatedAt?.toLocaleDateString(forceLocale === "en" ? "en-US" : "zh-CN") ?? "-"}` : tool.aiWorkflowCandidate.packageSize ? `${(Number(tool.aiWorkflowCandidate.packageSize) / 1024 / 1024).toFixed(1)} MB` : "-"} />
                  <Info label={workflowLinkOnly ? (forceLocale === "en" ? "Package verification" : "打包核验") : (forceLocale === "en" ? "Verified environments" : "实际验证环境")} value={workflowLinkOnly ? workflowPackageAwaitingReview ? (forceLocale === "en" ? "Awaiting price review" : "等待价格审核") : tool.aiWorkflowCandidate.failureReason === "CANDIDATE_TEST_FAILED" ? (forceLocale === "en" ? "Automated test did not pass" : "自动测试未通过") : (forceLocale === "en" ? "No ENHE package available" : "本站暂无可下载包") : tool.aiWorkflowCandidate.verifiedEnvironments.length ? tool.aiWorkflowCandidate.verifiedEnvironments.join(" · ") : localizedSystemRequirement || (forceLocale === "en" ? "Not recorded" : "暂无记录")} />
                </div>
                {workflowLinkOnly ? <p className="mt-4 rounded-xl border border-white/10 bg-white/8 p-4 text-sm leading-6 text-[#C5D0E2]">{forceLocale === "en" ? "Link-only reason: " : "仅提供链接的原因："}{workflowLinkOnlyReason}</p> : null}
              </section>

              {!workflowLinkOnly && !memberDownloadBlocked ? <AiWorkflowInstallPanel
                slug={tool.slug}
                locale={forceLocale}
                canGenerate={memberHasAccess || !paidAiWorkflow || Boolean(workflowVersionPurchase)}
                verifiedEnvironments={tool.aiWorkflowCandidate.verifiedEnvironments}
              /> : null}

            </>
          ) : null}
          <details
            id="tool-product-description"
            className="tool-detail-mobile-disclosure glass scroll-mt-24 rounded-2xl p-7"
            open
          >
            <summary className="tool-detail-disclosure-summary">
              {introTitle}
            </summary>
            <div className="tool-detail-disclosure-body">
              <SectionTitle title={introTitle} intro={productImagesIntro} />
              <div className="mt-6 space-y-7">
              {productVideos.map((video) => (
                <div key={video.src} className="tool-detail-product-video overflow-hidden rounded-2xl border border-white/10 bg-[#07101E]">
                  <ProductVideoPlayer
                    src={video.src}
                    title={video.title || `${localizedTool.primaryName} ${td.demoVideo}`}
                    fallbackText={
                      forceLocale === "en"
                        ? "Your browser does not support embedded video playback."
                        : "您的浏览器不支持内嵌视频播放。"
                    }
                    playLabel={forceLocale === "en" ? "Play product video" : "播放产品视频"}
                    poster={coverImage}
                    deferUntilClicked
                  />
                  {video.title || video.description ? (
                    <div className="border-t border-white/10 bg-white/6 p-5">
                      {video.title ? (
                        <h2 className="text-lg font-semibold text-[#F6FAFF]">
                          {video.title}
                        </h2>
                      ) : null}
                      {video.description ? (
                        <p className="mt-2 enhe-authored-text whitespace-pre-wrap text-sm leading-6 text-[#8F9DB2]">
                          {video.description}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ))}
              {tool.screenshots.length ? (
                <div className="tool-detail-product-gallery grid gap-5">
                  {tool.screenshots.map((screenshot, index) => {
                    const imageSrc = resolveToolImageSrc(screenshot);
                    return (
                      <div
                        key={`${screenshot}-${index}`}
                        className="tool-detail-product-image-frame overflow-hidden rounded-2xl bg-transparent"
                      >
                        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-transparent">
                          {imageSrc ? (
                            <Image
                              src={imageSrc}
                              alt={`${localizedTool.primaryName} ${td.productImageAlt} ${index + 1}`}
                              fill
                              className="content-thumbnail-outline object-contain"
                              sizes="(min-width: 1024px) 1040px, 100vw"
                              unoptimized
                            />
                          ) : (
                            <div className="absolute inset-0 bg-white/6" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
              <div className="tool-detail-copy-card rounded-2xl border border-white/10 bg-white/8 p-5">
                {isAiWorkflow ? <AiWorkflowContent content={localizedLongContent} toolId={tool.id} /> : <ToolRichContent content={localizedLongContent} toolId={tool.id} />}
              </div>
              </div>
            </div>
          </details>

          {hasTutorialSection ? (
          <details
            id="tool-tutorials"
            className="tool-detail-mobile-disclosure glass scroll-mt-24 rounded-2xl p-7"
            open
          >
            <summary className="tool-detail-disclosure-summary">
              {isSkillLearning ? td.courseContentTitle : td.tutorialsTitle}
            </summary>
            <div className="tool-detail-disclosure-body">
              <SectionTitle
                title={
                  isSkillLearning ? td.courseContentTitle : td.tutorialsTitle
                }
                intro={td.tutorialsIntro}
              />
              {paidSkillCourse && !hasDownloadPurchase ? (
              <div className="rounded-2xl border border-[#FFB86B]/25 bg-[#FFB86B]/8 p-6 text-center">
                <p className="text-sm font-semibold text-[#FFB86B]">
                  {forceLocale === "en"
                    ? "Please purchase this course to view the content"
                    : "请先购买课程后查看课程内容"}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {visibleTutorials.map((tutorial) => (
                  <div
                    key={tutorial.id}
                    className="rounded-2xl border border-white/10 bg-white/8 p-5"
                  >
                    <h3 className="mt-2 text-xl font-semibold">
                      {tutorial.title}
                    </h3>
                    <ToolRichContent
                      content={tutorial.content}
                      tone="muted"
                      className="mt-3 text-sm leading-7"
                    />
                    {resolveToolImageSrc(tutorial.imageUrl) ? (
                      <div className="mt-4">
                        <Image src={resolveToolImageSrc(tutorial.imageUrl)!} alt={tutorial.title} width={1200} height={800} className="h-auto w-full rounded-xl object-contain" unoptimized />
                      </div>
                    ) : null}
                    {tutorial.notes ? (
                      <div className="mt-4 rounded-xl border border-[#5EF1C7]/20 bg-[#5EF1C7]/8 p-4">
                        <p className="text-sm font-semibold text-[#5EF1C7]">
                          {td.notes}
                        </p>
                        <p className="mt-2 enhe-authored-text whitespace-pre-wrap text-sm leading-6 text-[#8F9DB2]">
                          {tutorial.notes}
                        </p>
                      </div>
                    ) : null}
                    {tutorial.commonErrors ? (
                      <div className="mt-4 rounded-xl border border-[#FFB86B]/20 bg-[#FFB86B]/8 p-4">
                        <p className="text-sm font-semibold text-[#FFB86B]">
                          {td.commonErrors}
                        </p>
                        <p className="mt-2 enhe-authored-text whitespace-pre-wrap text-sm leading-6 text-[#8F9DB2]">
                          {tutorial.commonErrors}
                        </p>
                      </div>
                    ) : null}
                    {tutorial.videoUrl ? (
                      <div className="mt-4">
                        {resolveProductVideoSrc(tutorial.videoUrl) ? (
                          <ProductVideoPlayer src={resolveProductVideoSrc(tutorial.videoUrl)!} title={tutorial.title} fallbackText={forceLocale === "en" ? "Video playback is unavailable." : "当前浏览器无法播放此视频。"} playLabel={forceLocale === "en" ? "Play tutorial video" : "播放教程视频"} deferUntilClicked />
                        ) : null}
                        <a href={resolveProductVideoSrc(tutorial.videoUrl) ?? undefined} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm text-[var(--marketing-accent)] underline">{forceLocale === "en" ? "Open tutorial video" : "打开教程视频"}</a>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
              )}
            </div>
          </details>
          ) : null}

          <div className="tool-detail-changelog-share-grid grid gap-6 lg:grid-cols-2">
          <section
            id="tool-changelog"
            className="tool-detail-changelog-card glass w-full min-w-0 scroll-mt-24 rounded-2xl p-7"
          >
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-3xl font-black tracking-normal text-[var(--marketing-text)] md:text-4xl">
                {td.changelogTitle}
              </h2>
              {visibleChangelogs.length ? (
                <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-[#8F9DB2]">
                  {td.changelogCount.replace("{count}", String(visibleChangelogs.length))}
                </span>
              ) : null}
            </div>
            <div className="mt-5">
              {visibleChangelogs.length ? (
                <div className="relative ml-2 border-l border-white/12 pl-6">
                  {(() => {
                    const item = visibleChangelogs[0];
                    const version = parseToolChangelogVersion(item.version);
                    const displayVersion = version ? `V${version.major}.${version.minor}` : item.version;
                    return (
                      <article key={item.id} className="relative pb-5">
                        <span className="absolute -left-[1.9rem] top-1 h-3 w-3 rounded-full bg-[var(--marketing-accent)]" aria-hidden="true" />
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#F6FAFF]">{displayVersion}</span>
                          <span className="rounded bg-[var(--marketing-accent)]/15 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[var(--marketing-accent)]">{td.changelogLatest}</span>
                          {item.releaseDate ? <time dateTime={item.releaseDate.toISOString()} className="text-xs text-[#8F9DB2]">{item.releaseDate.toLocaleDateString(forceLocale === "en" ? "en-US" : "zh-CN")}</time> : null}
                        </div>
                        <h3 className="mt-2 font-semibold text-[#F6FAFF]">{item.title}</h3>
                        <p className="enhe-authored-text mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-[#8F9DB2]">{item.content}</p>
                      </article>
                    );
                  })()}
                  {visibleChangelogs.length > 1 ? (
                    <details className="pt-1">
                      <summary className="cursor-pointer text-sm font-medium text-[var(--marketing-accent)]">{td.changelogOlderReleases} ({visibleChangelogs.length - 1})</summary>
                      <div className="mt-4 grid gap-4">
                        {visibleChangelogs.slice(1).map((item) => (
                          <article key={item.id} className="relative border-t border-white/10 pt-4">
                            <span className="absolute -left-[1.9rem] top-5 h-3 w-3 rounded-full border-2 border-[var(--marketing-accent)] bg-[#08111F]" aria-hidden="true" />
                            {item.releaseDate ? <time dateTime={item.releaseDate.toISOString()} className="text-xs text-[#8F9DB2]">{item.releaseDate.toLocaleDateString(forceLocale === "en" ? "en-US" : "zh-CN")}</time> : null}
                            <h3 className="mt-2 font-semibold text-[#F6FAFF]">{item.title}</h3>
                            <p className="enhe-authored-text mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-[#8F9DB2]">{item.content}</p>
                          </article>
                        ))}
                      </div>
                    </details>
                  ) : null}
                </div>
              ) : (
                <p className="rounded-2xl border border-white/10 bg-white/8 p-4 text-sm leading-6 text-[#8F9DB2]">
                  {publicChangelogFallback}
                </p>
              )}
            </div>
          </section>

          <ProductShareCard
            locale={forceLocale}
            title={localizedTool.primaryName}
            path={buildCanonicalToolPath(tool, forceLocale)}
          />
          </div>

          {hasHowToDelivery ? (
            <section id="tool-how-to" className="glass scroll-mt-24 rounded-2xl p-7">
              <SectionTitle
                title={forceLocale === "en" ? "How to use" : "如何使用"}
                intro={forceLocale === "en" ? "Follow these steps, then copy the prompt to install or configure the product." : "按步骤完成设置后，可一键复制提示词来安装或配置产品。"}
              />
              <ol className="mt-5 grid gap-4">
                {visibleUsageSteps.map((step, index) => (
                  <li key={`${index}-${step.title}`} className="flex gap-4 rounded-2xl border border-white/10 bg-white/8 p-5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--marketing-accent)]/15 text-sm font-semibold text-[var(--marketing-accent)]">{index + 1}</span>
                    <div>
                      <h3 className="font-semibold text-[#F6FAFF]">{step.title}</h3>
                      <p className="enhe-authored-text mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-[#8F9DB2]">{step.description}</p>
                    </div>
                  </li>
                ))}
              </ol>
              {memberDownloadBlocked ? (
                <MembershipDownloadGate locale={forceLocale} label={forceLocale === "en" ? "Get member installation prompt" : "获取会员安装提示词"} className="mt-5" />
              ) : paidDownloadProduct && !hasDownloadPurchase ? (
                <ButtonLink href="#tool-purchase" className="mt-5">{forceLocale === "en" ? "Purchase to get the prompt" : "购买后获取提示词"}</ButtonLink>
              ) : <InstallPromptButton toolId={tool.id} locale={forceLocale} />}
            </section>
          ) : null}

          {!isAiWorkflow ? faqSection : null}

          <section className="glass rounded-2xl p-7">
            <SectionTitle title={td.commentsTitle} />
            {user ? (
              <form action={createCommentAction} className="mb-6">
                <input type="hidden" name="toolId" value={tool.id} />
                <input type="hidden" name="slug" value={tool.slug} />
                <label
                  htmlFor="tool-comment-content"
                  className="mb-2 block text-sm font-semibold text-[#F6FAFF]"
                >
                  {forceLocale === "en" ? "Comment" : "评论内容"}
                </label>
                <StarRatingInput locale={forceLocale} />
                <textarea
                  id="tool-comment-content"
                  name="content"
                  data-emoji-picker="on"
                  required
                  minLength={2}
                  maxLength={1000}
                  aria-describedby={commentHelpId}
                  title={
                    forceLocale === "en"
                      ? "Enter 2 to 1000 characters before submitting."
                      : "请输入 2 到 1000 个字符后提交。"
                  }
                  className="min-h-28 w-full rounded-xl border border-white/12 bg-white/8 p-4 outline-none"
                  placeholder={td.commentPlaceholder}
                />
                <p
                  id={commentHelpId}
                  className="mt-2 text-xs leading-5 text-[#8F9DB2]"
                >
                  {forceLocale === "en"
                    ? "Required. Use 2 to 1000 characters. Reviews appear after moderation."
                    : "必填，2 到 1000 个字符。评论通过审核后展示。"}
                </p>
                <FormSubmitButton
                  className="comment-submit-button mt-3 text-base"
                  pendingLabel={
                    forceLocale === "en" ? "Submitting..." : "提交中..."
                  }
                >
                  {td.submitComment}
                </FormSubmitButton>
              </form>
            ) : (
              <p className="mb-6 text-sm text-[#8F9DB2]">{td.loginToComment}</p>
            )}
            <div className="space-y-3">
              {visibleComments.map((comment) => (
                <div
                  key={comment.id}
                  className="rounded-2xl border border-white/10 bg-white/8 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <UserAvatar
                        src={comment.avatarSrc}
                        alt=""
                        fallbackSeed={comment.user.id}
                        size={40}
                        className="h-10 w-10 shrink-0 rounded-full object-cover"
                      />
                      <p className="truncate text-sm text-[#8F9DB2]"><EmojiText text={comment.localizedAuthor} />{" "}
                    {comment.isPinned ? (
                      <span className="text-[#FFB86B]">· {td.pinned}</span>
                    ) : null}
                      </p>
                    </div>
                    {comment.sourceLabel ? <span className="text-sm">{comment.sourceLabel}</span> : null}
                    <CommentRatingDisplay rating={comment.publicRating} locale={forceLocale} />
                  </div>
                  <p className="enhe-authored-text mt-2 whitespace-pre-wrap break-words leading-7"><EmojiText text={comment.localizedContent || ""} /></p>
                  {comment.localizedAdminReply ? (
                    <div className="mt-4 rounded-xl border border-sky-400/20 bg-sky-400/10 p-4">
                      <p className="text-xs font-semibold text-sky-300">
                        {forceLocale === "en" ? "ENHE team reply" : "ENHE 团队回复"}
                      </p>
                      <p className="enhe-authored-text mt-2 whitespace-pre-wrap break-words text-sm leading-6">
                        <EmojiText text={comment.localizedAdminReply} />
                      </p>
                    </div>
                  ) : null}
                  {user && (user.role === "admin" || comment.user.id === user.id) ? (
                    <HoldDeleteForm action={deletePublicCommentAction} locale={forceLocale} label={forceLocale === "en" ? "Delete comment" : "删除评论"} className="mt-3 flex justify-end" data-delete-kind="public-comment">
                      <input type="hidden" name="id" value={comment.id} />
                    </HoldDeleteForm>
                  ) : null}
                </div>
              ))}
            </div>
          </section>

          {showDownloadLinkArea && !hasHowToDelivery ? (
            <section
              id="download-links"
              className="glass scroll-mt-24 rounded-2xl p-7"
            >
              <SectionTitle
                title={td.downloadLinksTitle}
                intro={td.downloadLinksIntro}
              />
              <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/8 p-5">
                <div className="min-w-0">
                  <p className="text-sm text-[#8F9DB2]">
                    {td.protectedDownloadLink}
                  </p>
                  {revealMemberLinks ? <MembershipDeliveryLinks toolId={tool.id} locale={forceLocale} /> : (
                    <LinkedDownloadLinkContent
                      content={getProtectedModelDeliveryContent(tool.id, visibleDownloadLinkContent, forceLocale)}
                      downloadHrefs={publicDownloadHrefs}
                    />
                  )}
                  <p className="mt-2 text-sm text-[#8F9DB2]">
                    {visibleDownloadFileName}
                  </p>
                </div>
                {canOpenDownloadEntry ? (
                  <div>
                    <Button asChild className="cursor-target tool-download-button h-auto min-h-11 rounded-full px-5 py-3 font-bold">
                      <a
                        href={publicDownloadHref ?? protectedDownloadHref}
                        data-no-card-glow
                        data-analytics-event="product_download_click"
                        data-analytics-entity-type="tool"
                        data-analytics-entity-id={tool.id}
                      >
                        {td.downloadNow}
                      </a>
                    </Button>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}
        </div>

        <details
          id="tool-related"
          className="tool-detail-mobile-disclosure mt-12 scroll-mt-24"
        >
          <summary className="tool-detail-disclosure-summary">
            {td.relatedTitle}
          </summary>
          <div className="tool-detail-disclosure-body">
            <SectionTitle title={td.relatedTitle} />
            <div className="grid gap-5 md:grid-cols-3">
              {related.map((item) => (
                <ToolCard key={item.id} tool={item} locale={forceLocale} />
              ))}
            </div>
          </div>
        </details>
        {isAiWorkflow ? <div className="mt-10">{faqSection}</div> : null}
      </main>
    </Container>
  );
}

function Info({ label, value, numeric = false }: { label: string; value: string; numeric?: boolean }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/8 p-4">
      <p className="text-xs text-[#8F9DB2]">{label}</p>
      <p className={`enhe-authored-text whitespace-pre-wrap break-words mt-2 font-semibold text-[#F6FAFF]${numeric ? " tabular-nums" : ""}`}>{value}</p>
    </div>
  );
}

const supportedAgentIconSources: Record<string, string> = {
  Codex: "/images/ai-agents/openai.svg",
  OpenClaw: "/images/ai-agents/openclaw.png",
  "Claude Code": "/images/ai-agents/claude.svg",
  Cursor: "/images/ai-agents/cursor.svg",
  Manus: "/images/ai-agents/manus.svg",
  Grok: "/images/ai-agents/grok.svg",
  Muse: "/images/ai-agents/muse.png",
  Dots: "/images/ai-agents/dots.png",
};

const supportedAgentLabels: Record<string, string> = {
  codex: "Codex",
  openclaw: "OpenClaw",
  "claude code": "Claude Code",
  claude_code: "Claude Code",
  cursor: "Cursor",
  cline: "Cline",
  manus: "Manus",
  grok: "Grok",
  muse: "Muse",
  dots: "Dots",
};

const supportedAgentFallbackIcons: Record<string, LucideIcon> = {
  Cline: Terminal,
};

function SupportedAgentsCard({ agents, locale }: { agents: string[]; locale: Locale }) {
  return (
    <section className="product-supported-agents-card" aria-label={locale === "en" ? "Supported AI agents" : "适用 AI 智能体"}>
      <p className="product-supported-agents-title">{locale === "en" ? "WORKS WITH THESE AI AGENTS" : "适用 AI 智能体"}</p>
      <div className="product-supported-agents-list">
        {agents.map((agentValue) => {
          const normalizedAgent = agentValue.trim().toLowerCase();
          const agent = supportedAgentLabels[normalizedAgent] ?? agentValue;
          const iconSrc = supportedAgentIconSources[agent];
          const Icon = supportedAgentFallbackIcons[agent] ?? Bot;
          return (
            <span className="product-supported-agent" key={agent}>
              <span className="product-supported-agent-icon">
                {iconSrc ? (
                  <Image
                    src={iconSrc}
                    width={22}
                    height={22}
                    alt=""
                    aria-hidden="true"
                    className="object-contain"
                  />
                ) : (
                  <Icon size={18} aria-hidden="true" />
                )}
              </span>
              <span>{agent}</span>
            </span>
          );
        })}
      </div>
    </section>
  );
}

function LinkedDownloadLinkContent({ content, downloadHrefs }: { content: string; downloadHrefs?: ReadonlyMap<string, string> }) {
  const segments = linkifyDownloadLinkContent(content);

  return (
    <p className="enhe-authored-text mt-2 whitespace-pre-wrap break-words text-base font-normal leading-7 text-[#F6FAFF]">
      {segments.map((segment, index) =>
        segment.type === "link" ? (
          <a
            key={`${segment.href}-${index}`}
            href={downloadHrefs?.get(segment.href) ?? segment.href}
            target="_blank"
            rel="nofollow noopener noreferrer"
      className="break-all text-[var(--marketing-accent)] underline decoration-[rgba(65,197,219,0.5)] underline-offset-4 transition-colors hover:text-[#8feaff]"
          >
            {segment.text}
          </a>
        ) : (
          <span key={`${segment.text}-${index}`}>{segment.text}</span>
        ),
      )}
    </p>
  );
}
