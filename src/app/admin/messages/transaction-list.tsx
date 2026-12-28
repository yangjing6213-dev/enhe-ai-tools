import type { Prisma } from "@prisma/client";
import Link from "next/link";
import { SubmitButton } from "@/app/admin/admin-ui";
import type { Locale } from "@/lib/i18n";
import { getNotificationDisplay } from "@/lib/notification-display";
import { markAllTransactionsReadAction, markTransactionReadAction } from "./actions";

export const transactionListQuery = {
  select: { id: true, type: true, title: true, content: true, linkUrl: true, readAt: true, createdAt: true },
  orderBy: [{ createdAt: "desc" }, { id: "desc" }],
} satisfies Prisma.NotificationFindManyArgs;

const labels = {
  zh: { read: "已读", unread: "未读", markRead: "标为已读", markAll: "全部标为已读", pending: "处理中…" },
  en: { read: "Read", unread: "Unread", markRead: "Mark as read", markAll: "Mark all as read", pending: "Processing…" },
};

export function MarkAllTransactionsRead({ through, locale }: { through: Date; locale: Locale }) {
  const copy = labels[locale];
  return (
    <form action={markAllTransactionsReadAction}>
      <input type="hidden" name="through" value={through.toISOString()} />
      <SubmitButton variant="secondary" pendingLabel={copy.pending} className="px-3 py-1 text-xs">
        {copy.markAll}
      </SubmitButton>
    </form>
  );
}

export function TransactionRows({ notices, locale }: {
  notices: Prisma.NotificationGetPayload<typeof transactionListQuery>[];
  locale: Locale;
}) {
  const copy = labels[locale];
  const dateLocale = locale === "en" ? "en-US" : "zh-CN";
  return notices.map(notice => {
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
  });
}
