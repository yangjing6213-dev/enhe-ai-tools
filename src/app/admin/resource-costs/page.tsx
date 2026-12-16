import { formatDashboardAmount } from "@/lib/admin-dashboard";
import { getAdminDictionary } from "@/lib/admin-i18n";
import { requireAdmin } from "@/lib/auth";
import { getCurrentLocale } from "@/lib/i18n";
import { getResourceCosts } from "@/lib/resource-costs";
import styles from "../dashboard.module.css";

const gb = 1024 ** 3;
const muted = "mt-2 text-sm leading-6 text-[var(--marketing-muted)]";
const card = "enhe-admin-card min-w-0 rounded-2xl border border-white/10 bg-white/6 p-4 [overflow-wrap:anywhere]";
const amount = "mt-2 text-2xl font-semibold tabular-nums text-[var(--marketing-accent)]";

function traffic(bytes: number) {
  if (bytes > 0 && bytes < gb / 100) return "< 0.01 GB";
  return `${(bytes / gb).toFixed(2)} GB`;
}

export default async function ResourceCostsPage() {
  await requireAdmin();
  const locale = await getCurrentLocale();
  const en = locale === "en";
  const data = await getResourceCosts();
  const cost = (bytes: number) => (bytes / gb) * data.pricePerGB;
  const estimate = (bytes: number) => cost(bytes) > 0 && cost(bytes) < 0.01 ? "< CNY 0.01" : formatDashboardAmount(cost(bytes));
  const unknown = (count: number) => en ? `Missing file sizes for ${count} grants` : `${count} 次缺少文件大小`;
  const dailyCost = data.todayBytes === null ? null : cost(data.todayBytes);
  const updated = data.updatedAt && new Date(data.updatedAt).toLocaleString(en ? "en-GB" : "zh-CN", {
    timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });

  return (
    <div className={styles.dashboard}>
      <h1 className="text-3xl font-black text-[var(--marketing-text)]">{getAdminDictionary(locale).nav.resourceCosts}</h1>
      <p className={muted}>
        {data.day} · {en ? "Beijing time" : "北京时间"}
        {updated && (en ? ` · Last check ${updated}` : ` · 最近检查 ${updated}`)}
      </p>

      <section className="surface-panel mt-6 p-4 sm:p-6">
        <h2 className="text-xl font-semibold">{en ? "COS download bucket · monitored egress" : "COS 下载桶 · 外网下行监控"}</h2>
        <p className={muted}>{en
          ? `Estimated at ${formatDashboardAmount(data.pricePerGB)} per GB (1 GB = 1,024³ bytes). Check the Tencent Cloud bill for final charges.`
          : `按每 GB ${data.pricePerGB.toFixed(2)} 元估算，1 GB 为 1024³ 字节。实际费用以腾讯云账单为准。`}</p>
        {data.stale && <p className="mt-3 font-semibold" role="status">{en ? "Monitoring data delayed" : "监控数据更新延迟"}</p>}
        <div className={`${styles.funnel} mt-4 gap-3`}>
          {(["todayBytes", "monthBytes"] as const).map((key) => {
            const bytes = data[key];
            return (
              <div key={key} className={card}>
                <h3 className="font-semibold">{key === "todayBytes" ? (en ? "Today" : "今日") : (en ? "This month" : "本月")}</h3>
                {bytes === null ? <p className={muted}>{en ? "No monitoring data" : "暂无监控数据"}</p> : <>
                  <p className={amount}>{traffic(bytes)}</p>
                  <p className={muted}>{en ? "Estimated cost" : "预估费用"} · {estimate(bytes)}</p>
                </>}
              </div>
            );
          })}
          <div className={card}>
            <h3 className="font-semibold">{en ? "Daily cost alerts" : "每日费用预警"}</h3>
            <p className={muted}>{en ? "Warning at CNY 20 · Urgent at CNY 50" : "20 元提醒 · 50 元紧急告警"}</p>
            {dailyCost !== null && dailyCost >= 20 && (
              <p role="status" className={dailyCost >= 50 ? "mt-2 font-bold text-red-600" : "mt-2 font-bold text-amber-700"}>
                {dailyCost >= 50 ? (en ? "Urgent threshold reached" : "已达紧急阈值") : (en ? "Warning threshold reached" : "已达提醒阈值")}
              </p>
            )}
            <p className={muted}>{en ? "Alerts do not stop downloads." : "预警不会停止下载或扣费。"}</p>
          </div>
        </div>
      </section>

      <section className="surface-panel mt-6 p-4 sm:p-6">
        <h2 className="text-xl font-semibold">{en ? "This month · estimated delivery costs" : "本月交付成本估算"}</h2>
        <p className={muted}>{en
          ? "Since tracking began, each COS link issued by ENHE counts as one full file. Actual transfers can differ. Untracked direct links, third parties, local files and unknown sizes are excluded from the estimate."
          : "从开始记录之日起，每次站内签发 COS 链接按完整文件大小估算，实际传输量可能不同。站外直链、第三方、本地文件和大小未知的记录不计入估算。"}</p>
        <div className={`${styles.funnel} mt-4 items-start gap-3`}>
          <div className={card}>
            <h3 className="font-semibold">{en ? "VIP delivery estimate" : "会员通道预估费用"}</h3>
            <p className={amount}>{data.vipUnknown > 0 && !data.vipBytes ? "—" : estimate(data.vipBytes)}</p>
            {data.vipUnknown > 0 && <p className={muted}>{unknown(data.vipUnknown)}</p>}
          </div>
          <div className={card}>
            <h3 className="font-semibold">{en ? "Paid membership revenue" : "已付会员开通收入"}</h3>
            <p className={amount}>{formatDashboardAmount(data.vipRevenue)}</p>
            <p className={muted}>{en ? "Before delivery and operating costs." : "收入未扣除交付及其他运营成本。"}</p>
          </div>
          <div className={card}>
            <h3 className="font-semibold">{en ? "Repeat grants" : "重复签发提醒"}</h3>
            <p className={muted}>{en ? "At least 3 grants per account, file and day." : "同一账号、同一文件、同一天签发至少 3 次。"}</p>
            {data.repeats.length ? <ul className="mt-3 space-y-3 text-sm">
              {data.repeats.map((row, index) => (
                <li key={index}>
                  <strong>{row.label}</strong>
                  <p>{en ? `${row.accounts} ${row.accounts === 1 ? "account" : "accounts"} · Up to ${row.maxGrants} grants in a day` : `${row.accounts} 个账号 · 单日最多 ${row.maxGrants} 次`}</p>
                </li>
              ))}
            </ul> : <p className={muted}>{en ? "No repeats at this threshold" : "暂无达到阈值的记录"}</p>}
          </div>
        </div>
        <div className={`${styles.trendAndReminders} mt-4 items-start gap-3`}>
          {(["files", "products"] as const).map((key) => (
            <section key={key} className={card}>
              <h3 className="font-semibold">{key === "files" ? (en ? "By file" : "文件预估流量排行") : (en ? "By product" : "商品交付成本排行")}</h3>
              {data[key].length ? (
                <ol className="mt-3 list-decimal space-y-3 pl-5 text-sm">
                  {data[key].map((row, index) => (
                    <li key={index}>
                      <strong>{row.label}</strong>
                      <p className="mt-1 tabular-nums">
                        {en ? `${row.grants} ${row.grants === 1 ? "grant" : "grants"}` : `签发 ${row.grants} 次`}
                        {row.unknown < row.grants && ` · ${traffic(row.bytes)} · ${estimate(row.bytes)}`}
                      </p>
                      {row.unknown > 0 && <p className={muted}>{unknown(row.unknown)}</p>}
                    </li>
                  ))}
                </ol>
              ) : <p className={muted}>{en ? "No grants recorded" : "暂无签发记录"}</p>}
            </section>
          ))}
        </div>
      </section>
    </div>
  );
}
