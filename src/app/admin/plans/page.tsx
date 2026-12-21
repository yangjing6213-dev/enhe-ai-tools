import Link from "next/link";
import { AdminSection } from "@/app/admin/admin-ui";
import { getCurrentLocale } from "@/lib/i18n";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { membershipPlans } from "@/lib/membership-plans";
import { getMembershipQuote, readMembershipOfferEnabled } from "@/lib/membership-pricing";

const copy = {
  zh: {
    title: "会员套餐未配置",
    intro: "当前环境未配置可购买的会员套餐。商品单独售价可在产品编辑页设置。",
    stateLabel: "功能状态",
    status: "未配置",
    cta: "去管理应用"
  },
  en: {
    title: "Membership plans unavailable",
    intro: "Membership plans are not configured in this environment. Set individual product prices in the product editor.",
    stateLabel: "Feature status",
    status: "Unavailable",
    cta: "Manage tools"
  }
} as const;

export default async function AdminPlansPage() {
  const locale = await getCurrentLocale();
  await requireAdmin(locale);
  const t = copy[locale];
  const entries = process.env.DATABASE_URL?.trim() ? await prisma.vipPlan.findMany({
    where: { id: { in: membershipPlans.map(plan => plan.id) } },
    select: { id: true, price: true, durationDays: true, status: true },
  }) : [];
  if (entries.length) {
    const enabled = await readMembershipOfferEnabled(prisma);
    const en = locale === "en";
    return (
      <AdminSection title={en ? "Membership plans" : "会员套餐"} intro={en ? "Review prices, terms and sales status for the three plans." : "查看三档套餐价格、有效期和销售状态。"}>
        <div className="enhe-admin-content-management enhe-admin-plans grid gap-4 md:grid-cols-3">
          {membershipPlans.map(plan => {
            const entry = entries.find(item => item.id === plan.id);
            const quote = entry ? getMembershipQuote(plan, Number(entry.price), enabled) : null;
            const active = quote && entry?.status === "active" && entry.durationDays === plan.days;
            return <article key={plan.id} className="enhe-admin-plans-disabled-card">
              <div className="enhe-admin-plans-status">
                <strong>{en ? plan.englishName : plan.name}</strong>
                <span>{quote ? "¥" + quote.amount : "—"} · {plan.days ? `${plan.days} ${en ? "days" : "天"}` : en ? "Lifetime" : "永久"}</span>
                <span>{active ? en ? "Available" : "可购买" : t.status}</span>
              </div>
            </article>;
          })}
          <Link href="/admin/settings#membership-pricing" className="enhe-admin-plans-cta md:col-span-3">{en ? "Manage prices and offer" : "管理价格与特惠"}</Link>
          <Link href="/admin/orders" className="enhe-admin-plans-cta md:col-span-3">{en ? "View orders" : "查看订单"}</Link>
        </div>
      </AdminSection>
    );
  }

  return (
    <AdminSection title={t.title} intro={t.intro}>
      <div className="enhe-admin-content-management enhe-admin-plans">
        <section className="enhe-admin-plans-disabled-card" aria-label={t.title}>
          <div className="enhe-admin-plans-status">
            <span>{t.stateLabel}</span>
            <strong>{t.status}</strong>
          </div>
          <Link href="/admin/software" className="enhe-admin-plans-cta">
            {t.cta}
            <span aria-hidden="true">→</span>
          </Link>
        </section>
      </div>
    </AdminSection>
  );
}
