import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteUserAdminAction, resetUserPasswordAction, updateUserAdminAction } from "@/app/admin/actions";
import { AdminContentShell, AdminSection, Field, inputClass, selectClass, SubmitButton } from "@/app/admin/admin-ui";
import { HoldDeleteForm } from "@/components/hold-delete-form";
import { PasswordInput } from "@/components/password-input";
import { decideAdminUserHardDelete, getAdminUserProtectedRecordCount, type AdminUserProtectedCounts } from "@/lib/admin-delete-protection";
import { adminUserBadges, adminUserMemberships } from "@/lib/admin-user-membership";
import { prisma } from "@/lib/db";
import { getCurrentLocale, type Locale } from "@/lib/i18n";

type AdminUserDetailPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

const copy = {
  zh: {
    title: "用户详情",
    intro: "编辑用户基础信息、重置密码，或在确认风险后删除用户账号。",
    error: "操作失败：{error}",
    back: "返回用户清单",
    noEmail: "未绑定邮箱",
    noPhone: "未绑定手机号",
    adminRole: "管理员",
    userRole: "用户",
    active: "启用",
    disabled: "禁用",
    counts: "{orders} 个订单 · {comments} 条评论",
    usageCounts: "下载 {downloads} 次 · AI账号服务使用 {usages} 次",
    registeredAt: "注册于 {date}",
    nickname: "昵称",
    role: "权限角色",
    status: "状态",
    saveUser: "保存用户",
    resetPassword: "重置密码",
    passwordPlaceholder: "至少 8 位临时密码",
    deleteTitle: "删除用户",
    deleteIntro: "没有订单、支付、退款、权益、评论、论坛内容、使用、巡检或管理员审计记录的空账号可以删除。登录记录、论坛点赞和举报不影响删除；有业务记录的账号只能禁用，相关记录会保留。",
    confirmDelete: "我确认删除此空账号及其登录记录、通知、点赞和收藏，删除后无法恢复。",
    deleteUser: "删除用户"
  },
  en: {
    title: "User details",
    intro: "Edit profile basics, reset password, or delete the user after risk confirmation.",
    error: "Operation failed: {error}",
    back: "Back to user list",
    noEmail: "No email",
    noPhone: "No phone",
    adminRole: "Admin",
    userRole: "User",
    active: "Active",
    disabled: "Disabled",
    counts: "{orders} orders · {comments} comments",
    usageCounts: "{downloads} downloads · {usages} AI account service uses",
    registeredAt: "Registered {date}",
    nickname: "Nickname",
    role: "Access role",
    status: "Status",
    saveUser: "Save user",
    resetPassword: "Reset password",
    passwordPlaceholder: "At least 8 temporary characters",
    deleteTitle: "Delete user",
    deleteIntro: "Accounts without protected orders, payments, refunds, entitlements, comments, forum posts or replies, usage, audits or admin history can be deleted. Login sessions, forum likes and reports do not block deletion. Protected accounts can only be disabled.",
    confirmDelete: "I confirm permanent deletion of this empty account and its login sessions, notifications, likes and favorites.",
    deleteUser: "Delete user"
  }
} as const;

export default async function AdminUserDetailPage({ params, searchParams }: AdminUserDetailPageProps) {
  const [{ id }, query, locale] = await Promise.all([params, searchParams, getCurrentLocale()]);
  const t = copy[locale];
  const now = new Date();
  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      memberships: adminUserMemberships(now),
      _count: {
        select: {
          orders: true,
          comments: true,
          downloadLogs: true,
          toolUsageLogs: true,
          memberships: true,
          paymentProofs: true,
          reviewedProofs: true,
          analyticsEvents: true,
          toolPurchases: true,
          vipAdjustments: true,
          vipOperations: true,
          refundRecords: true,
          refundRequests: true,
          adminAuditLogs: true,
          sessions: true,
          notifications: true,
          newsFavorites: true,
          newsLikes: true,
          forumPosts: true,
          forumReplies: true,
          forumLikes: true,
          forumReports: true,
          seoAuditProjects: true,
          seoAuditRuns: true,
          seoAuditCredits: true,
          seoAuditSubscriptions: true
        }
      }
    }
  });
  if (!user) notFound();
  const identity = [...adminUserBadges(user, now, locale), statusLabel(user.status, locale)].join(" · ");

  const protectedCounts = {
    orders: user._count.orders,
    memberships: user._count.memberships,
    paymentProofs: user._count.paymentProofs,
    reviewedProofs: user._count.reviewedProofs,
    comments: user._count.comments,
    downloadLogs: user._count.downloadLogs,
    toolUsageLogs: user._count.toolUsageLogs,
    analyticsEvents: user._count.analyticsEvents,
    toolPurchases: user._count.toolPurchases,
    vipAdjustments: user._count.vipAdjustments,
    vipOperations: user._count.vipOperations,
    refundRecords: user._count.refundRecords,
    refundRequests: user._count.refundRequests,
    adminAuditLogs: user._count.adminAuditLogs,
    sessions: user._count.sessions,
    notifications: user._count.notifications,
    newsFavorites: user._count.newsFavorites,
    newsLikes: user._count.newsLikes,
    forumPosts: user._count.forumPosts,
    forumReplies: user._count.forumReplies,
    forumLikes: user._count.forumLikes,
    forumReports: user._count.forumReports,
    seoAuditProjects: user._count.seoAuditProjects,
    seoAuditRuns: user._count.seoAuditRuns,
    seoAuditCredits: user._count.seoAuditCredits,
    seoAuditSubscriptions: user._count.seoAuditSubscriptions
  };
  const deleteDecision = decideAdminUserHardDelete({
    isTestData: user.isTestData,
    protectedCounts,
  });

  return (
    <AdminSection title={t.title} intro={t.intro}>
      <AdminContentShell className="enhe-admin-content-management enhe-admin-users enhe-admin-user-detail">
      {query.error ? (
        <p className="enhe-admin-user-state enhe-admin-user-state-error mb-5 rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-100">
          {t.error.replace("{error}", query.error)}
        </p>
      ) : null}

      <div className="enhe-admin-content-toolbar mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin/users" className="enhe-admin-user-back enhe-admin-content-primary-action rounded-full border border-white/15 px-5 py-3 text-sm font-semibold text-[#E8EEF8] transition hover:border-[#48F5D3]/50 hover:text-[#48F5D3]">
          {t.back}
        </Link>
      </div>

      <div className="enhe-admin-user-summary-card glass rounded-2xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p title={user.nickname || user.email || user.phone || user.id} className="enhe-admin-user-display-name truncate text-lg font-semibold">{user.nickname || user.email || user.phone || user.id}</p>
            <p title={`${user.email ?? t.noEmail} · ${user.phone ?? t.noPhone}`} className="enhe-admin-user-contact mt-2 truncate text-sm text-[#8B95A7]">
              {user.email ?? t.noEmail} · {user.phone ?? t.noPhone}
            </p>
          </div>
          <div className="enhe-admin-user-metadata grid min-w-0 max-w-full gap-1 text-right text-sm text-[#8B95A7]">
            <span className="enhe-admin-user-meta-item truncate" title={identity}>{identity}</span>
            <span className="enhe-admin-user-meta-item truncate" title={formatCounts(t.counts, user._count.orders, user._count.comments)}>{formatCounts(t.counts, user._count.orders, user._count.comments)}</span>
            <span className="enhe-admin-user-meta-item truncate" title={formatUsageCounts(t.usageCounts, user._count.downloadLogs, user._count.toolUsageLogs)}>{formatUsageCounts(t.usageCounts, user._count.downloadLogs, user._count.toolUsageLogs)}</span>
            <span className="enhe-admin-user-meta-item truncate">{user.isTestData ? (locale === "en" ? "Test data" : "测试数据") : (locale === "en" ? "Production data" : "生产数据")}</span>
            <span className="enhe-admin-user-meta-item truncate" title={formatProtectedCounts(protectedCounts, locale)}>{formatProtectedCounts(protectedCounts, locale)}</span>
            <span className="enhe-admin-user-meta-item truncate" title={t.registeredAt.replace("{date}", formatDate(user.createdAt, locale))}>{t.registeredAt.replace("{date}", formatDate(user.createdAt, locale))}</span>
          </div>
        </div>

        <div className="enhe-admin-user-action-grid mt-6 grid gap-4 lg:grid-cols-[1fr_320px]">
          <form action={updateUserAdminAction} className="enhe-admin-user-profile-form grid gap-4 md:grid-cols-3">
            <input type="hidden" name="id" value={user.id} />
            <Field label={t.nickname}>
              <input name="nickname" defaultValue={user.nickname ?? ""} className={inputClass} />
            </Field>
            <Field label={t.role}>
              <select name="role" defaultValue={user.role} className={selectClass}>
                <option value="user">{t.userRole}</option>
                <option value="admin">{t.adminRole}</option>
              </select>
            </Field>
            <Field label={t.status}>
              <select name="status" defaultValue={user.status} className={selectClass}>
                <option value="active">{t.active}</option>
                <option value="disabled">{t.disabled}</option>
              </select>
            </Field>
            <div className="md:col-span-3">
              <SubmitButton>{t.saveUser}</SubmitButton>
            </div>
          </form>

          <form action={resetUserPasswordAction} className="enhe-admin-user-reset-form rounded-2xl border border-white/10 bg-white/5 p-4">
            <input type="hidden" name="id" value={user.id} />
            <Field label={t.resetPassword}>
              <PasswordInput
                name="password"
                minLength={8}
                required
                placeholder={t.passwordPlaceholder}
                className={inputClass}
              />
            </Field>
            <div className="mt-4">
              <SubmitButton>{t.resetPassword}</SubmitButton>
            </div>
          </form>
        </div>

        <div className="enhe-admin-user-danger-panel mt-5 rounded-2xl border border-red-400/30 bg-red-400/10 p-4">
          <h3 className="font-semibold text-red-100">{t.deleteTitle}</h3>
          <p className="mt-2 text-sm leading-6 text-red-100/80">{t.deleteIntro}</p>
          {deleteDecision.allowed ? (
            <HoldDeleteForm action={deleteUserAdminAction} label={t.deleteUser} locale={locale} className="mt-4">
              <input type="hidden" name="id" value={user.id} />
              <label className="mb-4 flex gap-3 text-sm text-red-100">
                <input name="confirmDelete" type="checkbox" required value="DELETE_USER" className="mt-1" />
                <span>{t.confirmDelete}</span>
              </label>
            </HoldDeleteForm>
          ) : (
            <p className="mt-4 text-sm leading-6 text-red-100">
              {locale === "en"
                ? "This account has protected business records and cannot be deleted. Disable it to preserve these records."
                : "该账号存在需要保留的业务记录，暂不支持删除。可将账号状态改为“禁用”，相关记录会保留。"}
            </p>
          )}
        </div>
      </div>
      </AdminContentShell>
    </AdminSection>
  );
}

function statusLabel(status: string, locale: Locale) {
  if (status === "active") return copy[locale].active;
  return copy[locale].disabled;
}

function formatDate(value: Date, locale: Locale) {
  return value.toLocaleDateString(locale === "en" ? "en-US" : "zh-CN");
}

function formatCounts(template: string, orders: number, comments: number) {
  return template
    .replace("{orders}", String(orders))
    .replace("{comments}", String(comments));
}

function formatUsageCounts(template: string, downloads: number, usages: number) {
  return template
    .replace("{downloads}", String(downloads))
    .replace("{usages}", String(usages));
}

function formatProtectedCounts(counts: AdminUserProtectedCounts, locale: Locale) {
  const total = getAdminUserProtectedRecordCount(counts);
  return locale === "en" ? `${total} protected business records` : `${total} 条受保护业务记录`;
}
