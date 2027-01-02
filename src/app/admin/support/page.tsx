import Link from "next/link";
import { AdminSection } from "@/app/admin/admin-ui";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getCurrentLocale } from "@/lib/i18n";

const pageSize = 30;

export default async function AdminSupportPage({ searchParams }: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const locale = await getCurrentLocale();
  await requireAdmin(locale);

  const { page: raw } = await searchParams;
  const requested = typeof raw === "string" && /^[1-9]\d*$/.test(raw) ? Number(raw) : 1;
  const total = await prisma.customerSupportMessage.count();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Number.isSafeInteger(requested) ? Math.min(requested, pages) : 1;
  const messages = await prisma.customerSupportMessage.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize
  });

  const en = locale === "en";
  const dateFormat = new Intl.DateTimeFormat(en ? "en-GB" : "zh-CN", {
    dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Shanghai", hourCycle: "h23"
  });
  const status: Record<string, string> = en
    ? { accepted: "Accepted by mail server", partial: "Accepted for some recipients", disabled: "Email disabled", failed: "Email failed" }
    : { accepted: "邮件服务器已接收", partial: "邮件服务器仅接收了部分地址", disabled: "未启用邮件通知", failed: "邮件发送失败" };
  const link = "rounded-full border border-[var(--enhe-border)] px-4 py-2 text-sm font-semibold";

  return (
    <AdminSection title={en ? "Support inbox" : "客服留言"}
      intro={en
        ? "New messages appear here even if email notifications fail. Earlier messages are only in the support mailbox."
        : "这里显示收件箱启用后的留言。即使邮件通知失败，也可以在这里查看。更早的留言请查收客服邮箱。"}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--marketing-muted)]">
        <span>{en ? `${total} messages · Newest first` : `共 ${total} 条留言 · 最新在前`}</span>
        <span>{en ? "Beijing time (UTC+8)" : "北京时间"}</span>
      </div>
      <div className="mt-4 grid gap-4">
        {messages.map(item => (
          <article className="surface-panel min-w-0 p-4 sm:p-5" key={item.id}>
            <header className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <time className="font-semibold" dateTime={item.createdAt.toISOString()}>{dateFormat.format(item.createdAt)}</time>
              <span className={item.emailStatus === "failed" || item.emailStatus === "partial" ? "font-semibold text-red-600" : "text-[var(--marketing-muted)]"}>
                {status[item.emailStatus] ?? (en ? "Email status unconfirmed" : "邮件状态待确认")}
              </span>
            </header>
            <p className="my-4 whitespace-pre-wrap leading-7 [overflow-wrap:anywhere]">{item.message}</p>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-[var(--marketing-muted)] [overflow-wrap:anywhere]">
              <span>{en ? "Email · " : "联系邮箱 · "}{item.email
                ? <a className="font-semibold text-[var(--marketing-accent)] underline" href={`mailto:${item.email}`}>{item.email}</a>
                : (en ? "Not provided" : "未填写")}</span>
              <span>{en ? "Source · " : "来源 · "}{item.pagePath} · {item.locale === "en" ? "English" : "中文"}</span>
            </div>
          </article>
        ))}
        {!messages.length && (
          <p className="surface-panel p-8 text-center text-[var(--marketing-muted)]">
            {en ? "No support messages yet." : "暂无客服留言。"}
          </p>
        )}
      </div>
      {pages > 1 && (
        <nav className="mt-6 flex flex-wrap items-center justify-center gap-4" aria-label={en ? "Inbox pages" : "客服留言分页"}>
          {page > 1 && <Link prefetch={false} className={link} href={`/admin/support?page=${page - 1}`}>{en ? "Previous" : "上一页"}</Link>}
          <span className="text-sm">{page} / {pages}</span>
          {page < pages && <Link prefetch={false} className={link} href={`/admin/support?page=${page + 1}`}>{en ? "Next" : "下一页"}</Link>}
        </nav>
      )}
    </AdminSection>
  );
}
