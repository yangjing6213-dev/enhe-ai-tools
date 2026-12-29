import Link from "next/link";
import { AdminSection } from "@/app/admin/admin-ui";
import { PendingCommentCount, TransactionUnreadCount } from "@/app/admin/admin-nav";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import {
  adminTransactionInbox,
  countAdminMessagesByType,
  getAdminMessageTypeLabels,
  sortAdminMessages,
  type AdminMessage
} from "@/lib/admin-messages";
import { getCurrentLocale } from "@/lib/i18n";
import { MarkAllTransactionsRead, TransactionRows, transactionListQuery } from "./transaction-list";

export default async function AdminMessagesPage() {
  const locale = await getCurrentLocale();
  const admin = await requireAdmin(locale);
  const labels = getAdminMessageTypeLabels(locale);
  const copy = messageCopy[locale];
  const dateLocale = locale === "en" ? "en-US" : "zh-CN";

  const inbox = adminTransactionInbox(admin.id);
  const [transactions, unreadCount, pendingComments, pendingProofs, pendingRefunds, uploadErrors] = await Promise.all([
    prisma.notification.findMany({
      where: inbox,
      ...transactionListQuery,
      take: 5,
    }),
    prisma.notification.count({ where: { ...inbox, readAt: null } }),
    prisma.comment.count({ where: { status: "pending" } }),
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
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="/admin/comments?status=pending" prefetch={false} className="glass rounded-2xl p-5">
          <p className="text-sm font-semibold text-[var(--marketing-accent)]">{copy.pendingComments} <span aria-hidden="true">→</span></p>
          <p className="mt-3 text-3xl font-semibold"><PendingCommentCount key={pendingComments} count={pendingComments} /></p>
        </Link>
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
            <h2 className="scroll-mt-24 text-lg font-semibold" id="transaction-notices">{copy.transactions}</h2>
            <TransactionUnreadCount count={unreadCount} label={copy.unread} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {unreadCount > 0 && transactions.length > 0 && (
              <MarkAllTransactionsRead through={transactions[0].createdAt} locale={locale} />
            )}
            <Link href={locale === "en" ? "/en/user#notifications" : "/user#notifications"} className="text-sm font-semibold text-[var(--marketing-accent)]">
              {copy.inbox}
            </Link>
            <Link href="/admin/messages/transactions#transaction-list" prefetch={false} className="text-sm font-semibold text-[var(--marketing-accent)]">
              {copy.viewAll}
            </Link>
          </div>
        </div>
        {unreadCount > transactions.filter(notice => !notice.readAt).length && (
          <p className="mt-2 text-xs text-[var(--marketing-muted)]">{copy.olderUnread}</p>
        )}
        {transactions.length ? <TransactionRows notices={transactions} locale={locale} /> : <p className="mt-3 text-sm text-[var(--marketing-muted)]">{copy.noTransactions}</p>}
      </section>

      <div className="mt-8 space-y-3">
        {sortedMessages.map((message) => (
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
        ))}
        {!sortedMessages.length && !pendingComments && (
          <div className="glass rounded-2xl p-8 text-sm text-[#8B95A7]">{copy.empty}</div>
        )}
      </div>
    </AdminSection>
  );
}

const messageCopy = {
  zh: {
    title: "管理员消息中心",
    intro: "查看评论审核、交易通知、待审核付款、退款申请和上传异常。",
    pendingComments: "待审核评论",
    transactions: "最近交易通知",
    inbox: "查看站内信",
    viewAll: "查看全部",
    unread: "未读",
    olderUnread: "仅显示最近 5 条。全部标为已读也会处理更早的未读交易通知，可先点击“查看全部”核对。",
    noTransactions: "暂无交易通知。",
    paymentReviewTitle: "付款待审核：{orderNo}",
    refundTitle: "退款申请：{orderNo}",
    uploadFailedTitle: "文件上传异常",
    fileCleanupFailedTitle: "文件删除清理异常",
    userFallback: "用户",
    empty: "暂无待处理的付款、退款或上传异常。"
  },
  en: {
    title: "Admin message center",
    intro: "Review comments, transaction notifications, pending payments, refund requests, and upload issues.",
    pendingComments: "Pending comments",
    transactions: "Recent transaction notifications",
    inbox: "Open inbox",
    viewAll: "View all",
    unread: "Unread",
    olderUnread: "Only the latest 5 are shown. Marking all as read includes older transaction notices. Select “View all” to review them first.",
    noTransactions: "No transaction notifications yet.",
    paymentReviewTitle: "Payment pending review: {orderNo}",
    refundTitle: "Refund request: {orderNo}",
    uploadFailedTitle: "File upload issue",
    fileCleanupFailedTitle: "File cleanup issue",
    userFallback: "User",
    empty: "No pending payments, refunds, or upload issues."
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
