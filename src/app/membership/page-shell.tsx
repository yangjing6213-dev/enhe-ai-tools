import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container, SectionTitle } from "@/components/ui";
import { PublicSiteChrome } from "@/components/public-site-chrome";
import { MembershipCheckoutButton, MembershipPlanFocus } from "@/components/membership/membership-checkout-button";
import { MembershipCrown } from "@/components/membership/membership-marks";
import PixelCard from "@/components/membership/pixel-card";
import { getCurrentUser } from "@/lib/auth";
import { getOrCreateCsrfToken } from "@/lib/csrf";
import { prisma } from "@/lib/db";
import { getActiveMembership } from "@/lib/membership";
import { buildMembershipPath } from "@/lib/membership-navigation";
import { getMembershipQuote, readMembershipOfferEnabled } from "@/lib/membership-pricing";
import { getMembershipPlan, membershipPlans, memberDownloadProductTypes, type MembershipTier } from "@/lib/membership-plans";
import { buildCanonicalToolPath } from "@/lib/public-slugs";
import { isAiWorkflowPurchaseReady } from "@/lib/ai-workflows/rules";
import { resolveLocalizedToolIdentity } from "@/lib/tool-localization";
import { buildLocalePath, buildPageMetadata } from "@/lib/seo";
import type { Locale } from "@/lib/dictionaries";

const benefits: Record<Locale, Record<MembershipTier, string[]>> = {
  zh: {
    advanced: ["1 次人工咨询，最多 30 分钟"],
    super: ["2 次人工咨询，每次最多 30 分钟", "1 次远程协助，最多 60 分钟"],
    ultimate: ["1 次人工咨询，最多 30 分钟", "1 次远程协助，最多 60 分钟", "1 次专属顾问与开发需求评估，最多 30 分钟"],
  },
  en: {
    advanced: ["1 consultation, up to 30 minutes"],
    super: ["2 consultations, up to 30 minutes each", "1 remote support session, up to 60 minutes"],
    ultimate: ["1 consultation, up to 30 minutes", "1 remote support session, up to 60 minutes", "1 advisor and development assessment session, up to 30 minutes"],
  },
};

export function membershipMetadata(locale: Locale) {
  return buildPageMetadata({
    title: locale === "en" ? "Membership plans | ENHE AI" : "会员方案 | ENHE AI",
    description: locale === "en"
      ? "Compare Advanced, Super and Ultimate membership to download ENHE AI member resources and get support."
      : "比较高级、超级与至尊会员的有效期和服务权益，开通后下载 ENHE AI 会员专享资源。",
    path: "/membership",
    locale: locale === "en" ? "en_US" : "zh_CN",
    localeKey: locale,
  });
}

export async function MembershipPageShell({ locale, status, product, plan: requestedPlan }: {
  locale: Locale; status?: string; product?: string; plan?: string;
}) {
  const en = locale === "en";
  const databaseReady = Boolean(process.env.DATABASE_URL?.trim());
  const user = databaseReady ? await getCurrentUser() : null;
  const [offerEnabled, offers, membership, csrfToken, resources] = await Promise.all([
    databaseReady ? readMembershipOfferEnabled(prisma) : false,
    databaseReady ? prisma.vipPlan.findMany({
      where: { id: { in: membershipPlans.map(plan => plan.id) }, status: "active" },
      select: { id: true, durationDays: true, price: true },
    }) : [],
    user ? getActiveMembership(user.id) : null,
    user ? getOrCreateCsrfToken() : null,
    databaseReady ? prisma.tool.findMany({
      where: {
        status: "published", isMemberOnly: true, type: { in: [...memberDownloadProductTypes] },
        OR: [{ downloadFileId: { not: null } }, { deliveryMode: "how_to" }],
      },
      select: {
        id: true, type: true, slug: true, name: true, englishName: true,
        deliveryMode: true, installPrompt: true, usageSteps: true, downloadFileId: true,
        isDownloadPaid: true, downloadPrice: true,
        aiWorkflowCandidate: { select: { status: true, fileId: true, priceDecision: true, confirmedPrice: true } },
      },
      orderBy: [{ type: "asc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
    }) : [],
  ]);
  const eligibleResources = resources.filter((item) => {
    const hasDelivery = item.deliveryMode === "how_to"
      ? Boolean(item.installPrompt?.trim() && Array.isArray(item.usageSteps) && item.usageSteps.length)
      : Boolean(item.downloadFileId);
    if (!hasDelivery) return false;
    if (item.type !== "ai_workflow") return true;
    return isAiWorkflowPurchaseReady({
      candidateStatus: item.aiWorkflowCandidate?.status ?? "",
      candidateFileId: item.aiWorkflowCandidate?.fileId ?? null,
      toolFileId: item.downloadFileId,
      isDownloadPaid: item.isDownloadPaid,
      downloadPrice: Number(item.downloadPrice),
      priceDecision: item.aiWorkflowCandidate?.priceDecision ?? null,
      confirmedPrice: Number(item.aiWorkflowCandidate?.confirmedPrice ?? 0),
    });
  });
  const sourceResource = eligibleResources.find(({ id }) => id === product);
  const activePlan = getMembershipPlan(membership?.planId);
  const selectedPlan = getMembershipPlan(requestedPlan);
  const statusMessage = status === "already-active"
    ? (en ? "The Ultimate plan is already active on your account." : "你的账号已开通至尊会员。")
    : status === "price-changed"
      ? (en ? "The price has changed. Review the latest price and select your plan again." : "价格已更新，请核对最新价格后重新选择套餐。")
    : status === "price-pending"
      ? (en ? "You already have an unpaid order at a different price. Review it or wait for it to expire before ordering again." : "已有一笔价格不同的待付款订单。请先查看原订单，或等它过期后按新价格下单。")
    : status === "unavailable"
      ? (en ? "This plan is temporarily unavailable. Please refresh and try again." : "该套餐暂不可购买，请刷新后重试。")
      : null;

  const content = (
    <main className="enhe-membership-page">
      <Container>
        <SectionTitle as="h1" title={en ? "Choose your membership" : "选择会员套餐"} />
        <p className="enhe-membership-lead">{en
          ? "Every plan includes unlimited downloads of members-only resources while active. Choose the term and support that suit you."
          : "三档会员均可在有效期内不限次下载会员专享资源。按使用期限和所需服务选择套餐。"}</p>
        {membership ? (
          <p className="mt-3 text-sm">
            {en ? "Current membership · " : "当前会员 · "}
            {activePlan ? en ? activePlan.englishName : activePlan.name : membership.vipType}
            {" · "}
            {membership.isLifetime ? (en ? "Lifetime" : "永久") : membership.endTime?.toLocaleDateString(en ? "en-GB" : "zh-CN", { timeZone: "Asia/Shanghai" })}
          </p>
        ) : null}
        {statusMessage ? <p role="status" className="status-warning mt-4">
          {statusMessage} {status === "price-pending" ? <Link className="underline" href={buildLocalePath("/user", locale) + "#orders"}>{en ? "View orders" : "查看订单"}</Link> : null}
        </p> : null}
        <section className="enhe-membership-plan-grid" data-no-card-glow aria-label={en ? "Membership plans" : "会员套餐"}>
          {membershipPlans.map(plan => {
            const title = en ? plan.englishName : plan.name;
            const duration = plan.days ? (en ? `${plan.days} days` : `${plan.days} 天`) : (en ? "Lifetime" : "永久");
            const offer = offers.find(item => item.id === plan.id && item.durationDays === plan.days);
            const quote = offer ? getMembershipQuote(plan, Number(offer.price), offerEnabled) : null;
            const alreadyActive = plan.days === 0 && membership?.planId === plan.id;
            const selected = selectedPlan?.id === plan.id;
            const returnTo = buildMembershipPath(locale, plan, sourceResource?.id);
            const loginPath = `${buildLocalePath("/login", locale)}?returnTo=${encodeURIComponent(returnTo)}`;
            return (
              <PixelCard
                key={plan.id}
                colors={["#f6e820", "#3b82f6", "#a1a1aa"]}
                glowColor="#71717a"
                shape="square"
                origin="center"
                gap={5}
                pixelSize={2}
                speed={35}
                revealDuration={600}
                spotlight={0.5}
                glow={0.5}
                opacity={0.35}
                fade={0.7}
                trigger="hover"
                radius={24}
                clickPulse
                intro
                theme="light"
              >
                <article id={plan.id} className="enhe-membership-plan" aria-current={selected ? "true" : undefined} tabIndex={selected ? -1 : undefined}>
                  {selected ? <MembershipPlanFocus planId={plan.id} /> : null}
                  <MembershipCrown tier={plan.tier} label="" size={76} />
                  <h2>{title}{selected ? <span className="enhe-membership-selection">{en ? "Selected" : "已选"}</span> : null}</h2>
                  <p className="enhe-membership-price">
                    {quote || !databaseReady ? <strong>¥{quote?.amount ?? plan.amount}</strong> : null}
                    <span>{quote || !databaseReady ? "/ " : ""}{duration}</span>
                    {quote?.special ? <span className="enhe-membership-special">{en ? "Limited offer" : "限时特惠"}</span> : null}
                  </p>
                  <ul className="enhe-membership-benefits">
                    {[en ? "Unlimited downloads of member resources" : "会员专享资源不限次下载", ...benefits[locale][plan.tier]].map(benefit => (
                      <li key={benefit}><Check size={15} aria-hidden="true" />{benefit}</li>
                    ))}
                  </ul>
                  {alreadyActive || !quote ? (
                    <Button disabled className="enhe-membership-plan-action">
                      {alreadyActive ? (en ? "Already active" : "已开通") : (en ? "Temporarily unavailable" : "暂不可购买")}
                    </Button>
                  ) : csrfToken ? (
                    <MembershipCheckoutButton key={quote.amount} planId={plan.id} title={title} amount={quote.amount} locale={locale} csrfToken={csrfToken} />
                  ) : (
                    <Button asChild className="enhe-membership-plan-action">
                      <Link href={loginPath} data-analytics-event="click_open_vip" data-analytics-entity-type="plan" data-analytics-entity-id={plan.id}>{en ? `Sign in to choose ${title}` : `登录后选择${title}`}<ArrowRight size={16} aria-hidden="true" /></Link>
                    </Button>
                  )}
                </article>
              </PixelCard>
            );
          })}
        </section>
        <section id="member-resources" className="surface-panel mt-8 scroll-mt-24 rounded-2xl p-5 md:p-7">
          <h2 className="text-xl font-semibold">{en ? "Resources included in every plan" : "各档会员可领取的资源"}</h2>
          <p className="mt-2 text-sm text-[var(--marketing-muted)]">{en
            ? "The resources listed here are available while your membership is active. Other products keep their own free or individual purchase terms."
            : "下列资源可在会员有效期内领取。其他商品按各自页面显示的免费或单独购买规则获取。"}</p>
          {sourceResource ? (
            <Link className="mt-3 inline-block text-[var(--marketing-accent)] underline" href={buildCanonicalToolPath(sourceResource, locale)}>
              {en ? "Back to the product" : "返回原商品"}
            </Link>
          ) : null}
          {eligibleResources.length ? (
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {eligibleResources.map((resource) => (
                <li key={resource.id}>
                  <Link className="inline-block rounded-lg border px-3 py-2 text-[var(--marketing-accent)] hover:underline focus-visible:underline" href={buildCanonicalToolPath(resource, locale)}>
                    {resolveLocalizedToolIdentity(resource, locale).primaryName}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-[var(--marketing-muted)]">{en ? "No member resources are currently listed." : "当前暂无可展示的会员资源。"}</p>
          )}
        </section>
        <div className="mt-7 grid max-w-3xl gap-2 text-sm leading-6 text-[var(--marketing-muted)]">
          <p>{en
            ? "One-time payment. Renewing the same term adds days after its current end date. If multiple tiers are active, your account displays the highest tier."
            : "每次付款只开通所选套餐。同档续期从当期期满后接续，多档同时有效时展示最高等级。"}</p>
          <p>{en
            ? "Contact ENHE support with your order to book services. Advanced and Super services are available during the plan term. Ultimate includes lifetime downloads and the one-time service sessions listed above. Development work is quoted separately."
            : "凭会员订单联系 ENHE 客服预约人工服务。高级和超级会员请在有效期内预约。至尊会员可永久下载会员资源，人工服务按卡片所列次数预约，实际开发另行报价。"}</p>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            <Link href={buildLocalePath("/about", locale) + "#faq-contact"} className="underline">{en ? "Contact support" : "联系支持"}</Link>
            <Link href={buildLocalePath("/legal/membership-refund", locale)} className="underline">{en ? "Refund rules" : "退款规则"}</Link>
          </div>
        </div>
      </Container>
    </main>
  );
  return (
    <PublicSiteChrome
      forceLocale={locale}
      offerSurface="membership"
      showFooterMascot={false}
      languageHrefs={{
        zh: buildMembershipPath("zh", selectedPlan, sourceResource?.id),
        en: buildMembershipPath("en", selectedPlan, sourceResource?.id),
      }}
    >
      {content}
    </PublicSiteChrome>
  );
}
