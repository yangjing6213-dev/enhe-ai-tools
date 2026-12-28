import Link from "next/link";
import { redirect } from "next/navigation";
import { TransactionUnreadCount } from "@/app/admin/admin-nav";
import { AdminSection } from "@/app/admin/admin-ui";
import { adminTransactionInbox } from "@/lib/admin-messages";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getCurrentLocale } from "@/lib/i18n";
import { MarkAllTransactionsRead, TransactionRows, transactionListQuery } from "../transaction-list";

const pageSize = 30;
const statuses = ["all", "read", "unread"] as const;
type Status = typeof statuses[number];

function listHref(status: Status, page: number) {
  return `/admin/messages/transactions?status=${status}&page=${page}#transaction-list`;
}

async function getTransactions(adminId: string, status: Status, requested: number) {
  const inbox = adminTransactionInbox(adminId);
  // Keep the counts, page and bulk-read cutoff on the same snapshot, even on older pages.
  return prisma.$transaction(async tx => {
    const { _count, _max } = await tx.notification.aggregate({
      where: inbox, _count: { _all: true, readAt: true }, _max: { createdAt: true },
    });
    const unread = _count._all - _count.readAt;
    const total = { all: _count._all, read: _count.readAt, unread }[status];
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(requested, pages);
    const where = status === "all" ? inbox : { ...inbox, readAt: status === "read" ? { not: null } : null };
    const notices = await tx.notification.findMany({
      where, ...transactionListQuery, skip: (page - 1) * pageSize, take: pageSize,
    });
    return { notices, total, page, pages, unread, through: _max.createdAt };
  }, { isolationLevel: "RepeatableRead" });
}

export default async function AdminTransactionsPage({ searchParams }: {
  searchParams: Promise<{ status?: string | string[]; page?: string | string[] }>;
}) {
  const locale = await getCurrentLocale();
  const admin = await requireAdmin(locale);
  const params = await searchParams;
  const status = params.status === "read" || params.status === "unread" ? params.status : "all";
  const pageParam = typeof params.page === "string" && /^[1-9]\d*$/.test(params.page) ? Number(params.page) : 1;
  const requested = Number.isSafeInteger(pageParam) ? pageParam : 1;
  const { notices, total, page, pages, unread, through } = await getTransactions(admin.id, status, requested);
  if (page !== requested) redirect(listHref(status, page));

  const en = locale === "en";
  const labels = en ? { all: "All", read: "Read", unread: "Unread" } : { all: "全部", read: "已读", unread: "未读" };
  const empty = en
    ? { all: "No transaction notifications yet.", read: "No read transaction notifications.", unread: "No unread transaction notifications." }
    : { all: "暂无交易通知。", read: "暂无已读交易通知。", unread: "暂无未读交易通知。" };
  const canMarkAll = status !== "read" && unread > 0 && through !== null;
  const controls = [{ page: page - 1, label: en ? "Previous" : "上一页" }, { page: page + 1, label: en ? "Next" : "下一页" }];
  const button = "rounded-full border border-[var(--enhe-border)] px-4 py-2 text-sm font-semibold";
  return (
    <AdminSection title={en ? "Transaction notifications" : "交易通知"}>
      <section id="transaction-list" aria-label={en ? "Transaction list" : "交易通知列表"}
        className="surface-panel scroll-mt-36 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label={en ? "Read status" : "阅读状态"} className="flex flex-wrap gap-2">
            {statuses.map(tab => (
              <Link key={tab} href={listHref(tab, 1)} prefetch={false} aria-current={status === tab ? "page" : undefined}
                className={status === tab ? "rounded-full bg-[var(--marketing-accent)] px-4 py-2 text-sm font-semibold text-white" : button}>
                {labels[tab]}
              </Link>
            ))}
          </nav>
          <div className="flex flex-wrap items-center gap-3">
            <TransactionUnreadCount count={unread} label={labels.unread} />
            {canMarkAll && <MarkAllTransactionsRead through={through} locale={locale} />}
            <Link href="/admin/messages#transaction-notices" prefetch={false} className="text-sm font-semibold text-[var(--marketing-accent)]">
              {en ? "Back to message center" : "返回消息中心"}
            </Link>
          </div>
        </div>
        {canMarkAll && unread > notices.filter(notice => !notice.readAt).length && (
          <p className="mt-3 text-xs text-[var(--marketing-muted)]">
            {en ? "Mark all as read applies to unread transactions on all pages." : "“全部标为已读”会同时处理其他页的未读交易通知。"}
          </p>
        )}
        {notices.length ? <TransactionRows notices={notices} locale={locale} /> : (
          <p className="py-10 text-center text-sm text-[var(--marketing-muted)]">{empty[status]}</p>
        )}
        <nav aria-label={en ? "Transaction pagination" : "交易通知分页"}
          className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--enhe-border)] pt-4">
          <span className="text-sm text-[var(--marketing-muted)]">
            {en ? `${total} ${total === 1 ? "notification" : "notifications"} · Page ${page} of ${pages}` : `共 ${total} 条 · 第 ${page} / ${pages} 页`}
          </span>
          <div className="flex flex-wrap gap-2">
            {controls.map(({ page: target, label }) =>
              target < 1 || target > pages
                ? <button key={label} type="button" disabled className={button + " cursor-not-allowed opacity-50"}>{label}</button>
                : <Link key={label} href={listHref(status, target)} prefetch={false} className={button}>{label}</Link>
            )}
          </div>
        </nav>
      </section>
    </AdminSection>
  );
}
