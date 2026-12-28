import Link from "next/link";
import { AdminSection, SubmitButton } from "@/app/admin/admin-ui";
import { TransactionUnreadCount } from "@/app/admin/admin-nav";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { getNotificationDisplay } from "@/lib/notification-display";
import {
  adminTransactionInbox,
  countAdminMessagesByType,
  getAdminMessageTypeLabels,
  sortAdminMessages,
  type AdminMessage
} from "@/lib/admin-messages";
import { getCurrentLocale } from "@/lib/i18n";
import { markAllTransactionsReadAction, markTransactionReadAction } from "./actions";

export default async function AdminMessagesPage() {
  const locale = await getCurrentLocale();
  const admin = await requireAdmin(locale);
  const labels = getAdminMessageTypeLabels(locale);
  const copy = messageCopy[locale];
  const dateLocale = locale === "en" ? "en-US" : "zh-CN";

  const inbox = adminTransactionInbox(admin.id);
  const [transactions, unreadCount, pendingProofs, pendingRefunds, uploadErrors] = await Promise.all([
    prisma.notification.findMany({
      where: inbox,
      select: { id: true, type: true, title: true, content: true, linkUrl: true, readAt: true, createdAt: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 5,
    }),
    prisma.notification.count({ where: { ...inbox, readAt: null } }),
    prisma.paymentProof.findMany({
      where: { reviewStatus: "pending" },
      include: { order: true, user: true },
      orderBy: { createdAt: "desc" },
      take: 20
    }),
    prisma.orderRefundRecord.findMany({
      where: { status: "pending" },
      include: { order: true, requester: true },
      orderBy: { createdAt: "desc" },
      take: 20
    }),
    prisma.adminAuditLog.findMany({
      where: { action: { in: ["file.upload.failed", "file.delete.cos_failed", "file.delete.local_failed"] } },
      include: { admin: true },
      orderBy: { createdAt: "desc" },
      take: 20
    })
  ]);

  const messages: AdminMessage[] = [
    ...pendingProofs.map((proof) => ({
      id: `proof-${proof.id}`,
      type: "payment_review" as const,
      title: copy.paymentReviewTitle.replace("{orderNo}", proof.order.orderNo),
      content: `${proof.user.email ?? proof.user.phone ?? proof.userId} · ${proof.paymentMethod} · ${proof.createdAt.toLocaleString(dateLocale)}`,
      href: "/admin/payments",
      severity: "high" as const,
      createdAt: proof.createdAt
    })),
    ...pendingRefunds.map((refund) => ({
      id: `refund-${refund.id}`,
      type: "refund_pending" as const,
      title: copy.refundTitle.replace("{orderNo}", refund.order.orderNo),
      content: `${refund.requester?.email ?? refund.requester?.phone ?? copy.userFallback} · ¥${Number(refund.amount).toFixed(2)} · ${refund.reason}`,
      href: `/admin/orders?q=${encodeURIComponent(refund.order.orderNo)}`,
      severity: "high" as const,
      createdAt: refund.createdAt
    })),
    ...uploadErrors.map((audit) => ({
      id: `audit-${audit.id}`,
      type: "upload_error" as const,
      title: audit.action === "file.upload.failed" ? copy.uploadFailedTitle : copy.fileCleanupFailedTitle,
      content: `${localizeAuditSummary(audit.summary, locale)} · ${audit.createdAt.toLocaleString(dateLocale)}`,
      href: "/admin/files",
      severity: audit.action === "file.delete.cos_failed" ? "high" as const : "medium" as const,
      createdAt: audit.createdAt
    }))
  ];
  const sortedMessages = sortAdminMessages(messages);
  const counts = countAdminMessagesByType(messages);

  return (
    <AdminSection title={copy.title} intro={copy.intro}>
      <div className="grid gap-4 md:grid-cols-3">
        {Object.entries(labels).map(([type, label]) => (
          <div key={type} className="glass rounded-2xl p-5">
            <p className="text-sm text-[#8B95A7]">{label}</p>
            <p className="mt-3 text-3xl font-semibold text-[#48F5D3]">{counts[type as keyof typeof counts]}</p>
          </div>
        ))}
      </div>

      <section className="surface-panel mt-6 p-5" aria-labelledby="transaction-notices">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 className="text-lg font-semibold" id="transaction-notices">{copy.transactions}</h2>
            <TransactionUnreadCount count={unreadCount} label={copy.unread} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {unreadCount > 0 && transactions.length > 0 && (
              <form action={markAllTransactionsReadAction}>
                <input type="hidden" name="through" value={transactions[0].createdAt.toISOString()} />
                <SubmitButton variant="secondary" pendingLabel={copy.pending} className="px-3 py-1 text-xs">
                  {copy.markAll}
                </SubmitButton>
              </form>
            )}
            <Link href={locale === "en" ? "/en/user#notifications" : "/user#notifications"} className="text-sm font-semibold text-[var(--marketing-accent)]">
              {copy.inbox}
            </Link>
          </div>
        </div>
        {unreadCount > transactions.filter(notice => !notice.readAt).length && (
          <p className="mt-2 text-xs text-[var(--marketing-muted)]">{copy.olderUnread}</p>
        )}
        {transactions.length ? transactions.map(notice => {
          const display = getNotificationDisplay(notice, locale);
          return (
            <div key={notice.id} className="mt-3 flex flex-wrap items-center gap-3 border-t border-[var(--enhe-border)] pt-3 text-sm">
              <Link id={`transaction-${notice.id}`} href={notice.linkUrl ?? "/admin/orders"} prefetch={false}
                className="min-w-0 flex-[1_1_18rem] [overflow-wrap:anywhere]">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <strong>
                    <span className={notice.readAt ? "mr-2 font-normal text-[var(--marketing-muted)]" : "mr-2 text-[var(--marketing-accent)]"}>
                      {notice.readAt ? copy.read : copy.unread}
                    </span>
                    {display.title}
                  </strong>
                  <time className="text-xs text-[var(--marketing-muted)]" dateTime={notice.createdAt.toISOString()}>
                    {notice.createdAt.toLocaleString(dateLocale, { timeZone: "Asia/Shanghai" })}
                  </time>
                </div>
                <p className="mt-1 leading-6">{display.content}</p>
              </Link>
              {!notice.readAt && (
                <form action={markTransactionReadAction} className="ml-auto">
                  <input type="hidden" name="id" value={notice.id} />
                  <SubmitButton variant="secondary" pendingLabel={copy.pending} className="px-3 py-1 text-xs"
                    aria-describedby={`transaction-${notice.id}`}>
                    {copy.markRead}
                  </SubmitButton>
                </form>
              )}
            </div>
          );
        }) : <p className="mt-3 text-sm text-[var(--marketing-muted)]">{copy.noTransactions}</p>}
      </section>

      <div className="mt-8 space-y-3">
        {sortedMessages.length ? sortedMessages.map((message) => (
          <Link key={message.id} href={message.href} className="glass block rounded-2xl p-5 transition hover:border-[#48F5D3]/40 hover:bg-[#48F5D3]/8">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-[#E8EEF8]">{message.title}</p>
                {message.content ? <p className="mt-2 text-sm leading-6 text-[#8B95A7]">{message.content}</p> : null}
              </div>
              <span className={`rounded-full border px-3 py-1 text-xs ${
                message.severity === "high"
                  ? "border-[#FFB86B]/30 bg-[#FFB86B]/10 text-[#FFB86B]"
                  : message.severity === "medium"
                    ? "border-[#7AA7FF]/30 bg-[#7AA7FF]/10 text-[#9BBCFF]"
                    : "border-white/10 bg-white/5 text-[#8B95A7]"
              }`}>
                {labels[message.type]}
              </span>
            </div>
          </Link>
        )) : (
          <div className="glass rounded-2xl p-8 text-sm text-[#8B95A7]">{copy.empty}</div>
        )}
      </div>
    </AdminSection>
  );
}

const messageCopy = {
  zh: {
    title: "管理员消息中心",
    intro: "查看交易通知、待审核付款、退款申请和上传异常。",
    transactions: "最近交易通知",
    inbox: "查看站内信",
    unread: "未读",
    read: "已读",
    markRead: "标为已读",
    markAll: "全部标为已读",
    olderUnread: "仅显示最近 5 条。全部标为已读也会处理更早的未读交易通知，可先在站内信查看。",
    pending: "处理中…",
    noTransactions: "暂无交易通知。",
    paymentReviewTitle: "付款待审核：{orderNo}",
    refundTitle: "退款申请：{orderNo}",
    uploadFailedTitle: "文件上传异常",
    fileCleanupFailedTitle: "文件删除清理异常",
    userFallback: "用户",
    empty: "当前没有待处理消息。"
  },
  en: {
    title: "Admin message center",
    intro: "Review transaction notifications, pending payments, refund requests, and upload issues.",
    transactions: "Recent transaction notifications",
    inbox: "Open inbox",
    unread: "Unread",
    read: "Read",
    markRead: "Mark as read",
    markAll: "Mark all as read",
    olderUnread: "Only the latest 5 are shown. Marking all as read includes older transaction notices. You can review them in your inbox first.",
    pending: "Processing…",
    noTransactions: "No transaction notifications yet.",
    paymentReviewTitle: "Payment pending review: {orderNo}",
    refundTitle: "Refund request: {orderNo}",
    uploadFailedTitle: "File upload issue",
    fileCleanupFailedTitle: "File cleanup issue",
    userFallback: "User",
    empty: "No pending messages."
  }
} as const;

function localizeAuditSummary(summary: string, locale: "zh" | "en") {
  if (locale === "zh") return summary;
  if (summary.includes("File upload failed before creating file record")) {
    return "File upload failed before creating a file record";
  }
  return summary
    .replace("鏂囦欢璁板綍宸插垹闄わ紝浣嗚繙绋?鐗╃悊鏂囦欢娓呯悊澶辫触", "File record was deleted, but remote or physical cleanup failed")
    .replace("涓婁紶澶辫触", "Upload failed");
}
