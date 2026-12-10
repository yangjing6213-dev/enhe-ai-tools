import type { ToolType } from "@prisma/client";
import Link from "next/link";
import { formatDashboardAmount } from "@/lib/admin-dashboard";
import { getAdminDashboardData } from "@/lib/admin-dashboard-data";
import { getAdminDictionary } from "@/lib/admin-i18n";
import { getAdminToolEditPath } from "@/lib/admin-tool-routes";
import { requireAdmin } from "@/lib/auth";
import { getCurrentLocale } from "@/lib/i18n";
import styles from "./dashboard.module.css";

const pendingPaymentsPath = "/admin/payments?status=pending";
const pendingRefundsPath = "/admin/refunds?status=pending";

export default async function AdminDashboardPage() {
  await requireAdmin();
  const locale = await getCurrentLocale();
  const { dashboard: t, nav } = getAdminDictionary(locale);
  const data = await getAdminDashboardData();
  const typeLabels: Record<ToolType, string> = {
    software: nav.software,
    online: nav.onlineTools,
    skill_learning: nav.skillLearning,
    ai_skill: nav.aiSkills,
    ai_workflow: nav.aiWorkflows,
    ai_model: nav.aiModels,
    comfyui_workflow: nav.comfyUiWorkflows,
  };
  const { growthPercent, refundRate, orderConversion, pendingProofs, pendingRefunds } = data;
  const maxTrendAmount = Math.max(1, ...data.revenueTrend.map((bucket) => Math.abs(bucket.amount)));
  const maxEventCount = Math.max(1, ...data.operationsEvents.map((event) => event.count));

  return (
    <div className={styles.dashboard}>
      <h1 className="text-3xl font-black text-[var(--marketing-text)]">{t.title}</h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-[#8B95A7]">
        {t.intro}
      </p>

      <div className={`${styles.stats} mt-8 gap-4`}>
        <Stat label={t.stats.paidRevenue} value={formatDashboardAmount(data.netRevenue)} accent />
        <Stat label={t.stats.todayRevenue} value={formatDashboardAmount(data.todayRevenue)} />
        <Stat label={t.stats.paymentReviews} value={pendingProofs} href={pendingPaymentsPath} warn={pendingProofs > 0} />
        <Stat label={t.stats.refundReviews} value={pendingRefunds} href={pendingRefundsPath} warn={pendingRefunds > 0} />
        <Stat label={t.stats.users} value={data.users} />
        <Stat
          label={t.stats.newUsers7d}
          value={data.recentUsers}
          detail={growthPercent === null ? t.noGrowthBaseline : `${growthPercent >= 0 ? "+" : ""}${growthPercent}%`}
        />
        <Stat
          label={t.stats.orderConversion}
          value={orderConversion === null ? "—" : `${orderConversion}%`}
          detail={`${data.paidOrderCount} / ${data.payableOrderCount}`}
        />
        <Stat
          label={t.stats.refundRate}
          value={refundRate === null ? "—" : `${refundRate}%`}
          detail={`${data.refundedOrderCount} / ${data.paidOrderCount}`}
          warn={refundRate !== null && refundRate > 10}
        />
        <Stat label={t.stats.tools} value={data.totalTools} />
        <Stat label={t.stats.publishedTools} value={`${data.publishedTools} / ${data.totalTools}`} />
      </div>

      <section className="surface-panel mt-8 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">{t.eventsTitle}</h2>
          <span className="text-xs text-[#8B95A7]">{t.eventsNote}</span>
        </div>
        <div className={`${styles.funnel} mt-5 gap-3`}>
          {data.operationsEvents.map((row) => (
            <div key={row.eventName} className="enhe-admin-card min-w-0 rounded-2xl border border-white/10 bg-white/6 p-4">
              <p className="text-sm font-semibold text-[#E8EEF8]">{t.eventLabels[row.eventName]}</p>
              <p className="mt-3 text-3xl font-semibold text-[var(--marketing-accent)]">{row.count}</p>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-[var(--marketing-accent)]" style={{ width: `${(row.count / maxEventCount) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className={`${styles.trendAndReminders} mt-8 gap-6`}>
        <section className="surface-panel p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">{t.trendTitle}</h2>
            <span className="text-xs text-[#8B95A7]">{t.trendNote}</span>
          </div>
          <div className="mt-5 grid h-56 grid-cols-7 items-end gap-1 sm:gap-3">
            {data.revenueTrend.map((bucket) => (
              <div key={bucket.date} className="flex h-full flex-col justify-end gap-2">
                <div className="text-center text-[11px] text-[#8B95A7] [overflow-wrap:anywhere]">{formatDashboardAmount(bucket.amount)}</div>
                <div
                  className={`rounded-t-xl bg-gradient-to-t ${bucket.amount < 0 ? "from-rose-600 to-rose-400" : "from-[var(--marketing-accent)] to-[#56bfd0]"}`}
                  style={{ height: `${(Math.abs(bucket.amount) / maxTrendAmount) * 150}px` }}
                />
                <div className="text-center text-[11px] text-[#8B95A7]">{bucket.date.slice(5)}</div>
              </div>
            ))}
          </div>
          {data.undatedMovements > 0 && (
            <p className="mt-3 text-xs text-[#8B95A7]">
              {t.undatedMovements.replace("{count}", String(data.undatedMovements))}
            </p>
          )}
        </section>

        <section className="surface-panel p-6">
          <h2 className="text-xl font-semibold">{t.remindersTitle}</h2>
          <div className="mt-5 grid gap-3 text-sm">
            <QuickItem label={t.stats.paymentReviews} value={pendingProofs} href={pendingPaymentsPath} />
            <QuickItem label={t.stats.refundReviews} value={pendingRefunds} href={pendingRefundsPath} />
          </div>
          <div className="mt-6 rounded-xl border border-white/10 bg-white/5 p-4 text-sm leading-6 text-[#8B95A7]">
            <h3 className="font-semibold">{t.toolMix}</h3>
            <dl className="mt-2 space-y-1">
              {data.inventoryByType.map((row) => (
                <div key={row.type} className="flex justify-between gap-3">
                  <dt>{typeLabels[row.type]}</dt>
                  <dd className="shrink-0 font-semibold">{row.published} / {row.total}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </div>

      <section className="surface-panel mt-8 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">{t.popularTools}</h2>
          <span className="text-xs text-[#8B95A7]">{t.popularToolsNote}</span>
        </div>
        <div className="mt-5 space-y-3">
          {data.rankedTools.length ? (
            data.rankedTools.map((tool, index) => (
              <Link
                key={tool.id}
                href={getAdminToolEditPath(tool.type, tool.id)}
                className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/5 px-4 py-3 transition hover:border-[var(--marketing-accent)]/40 hover:bg-[var(--marketing-accent)]/8"
              >
                <span className="text-sm font-semibold text-[#E8EEF8]">
                  {index + 1}. {tool.name}
                </span>
                <span className="text-xs text-[#8B95A7]">
                  {t.popularToolStats
                    .replace("{downloads}", String(tool.downloadCount))
                    .replace("{usage}", String(tool.usageCount))
                    .replace("{score}", String(tool.score))}
                </span>
              </Link>
            ))
          ) : (
            <p className="text-sm text-[#8B95A7]">{t.noToolActivity}</p>
          )}
        </div>
        {data.unattributedDownloads > 0 && (
          <p className="mt-3 text-xs text-[#8B95A7]">
            {t.unattributedDownloads.replace("{count}", String(data.unattributedDownloads))}
          </p>
        )}
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  detail,
  href,
  accent = false,
  warn = false
}: {
  label: string;
  value: number | string;
  detail?: string;
  href?: string;
  accent?: boolean;
  warn?: boolean;
}) {
  const content = (
    <>
      <p className="text-sm text-[#8B95A7]">{label}</p>
      <p className={`mt-3 break-words text-3xl font-semibold [overflow-wrap:anywhere] ${warn ? "text-[#FFB86B]" : accent ? "text-[var(--marketing-accent)]" : "text-[#E8EEF8]"}`}>{value}</p>
      {detail && <p className="mt-1 text-xs text-[#8B95A7]">{detail}</p>}
    </>
  );

  if (href) {
    return (
      <Link href={href} className="surface-panel block p-6 transition hover:border-[var(--marketing-accent)]/40 hover:bg-[var(--marketing-accent)]/8">
        {content}
      </Link>
    );
  }

  return <div className="surface-panel p-6">{content}</div>;
}

function QuickItem({ label, value, href }: { label: string; value: number; href: string }) {
  return (
    <Link href={href} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3 transition hover:border-[var(--marketing-accent)]/40">
      <span className="text-[#8B95A7]">{label}</span>
      <span className="font-semibold text-[#E8EEF8]">{value}</span>
    </Link>
  );
}
