import type { ToolType } from "@prisma/client";
import Link from "next/link";
import type { getAdminDownloadHistory } from "@/lib/admin-dashboard-data";
import type { Locale } from "@/lib/i18n";
import { buildCanonicalToolPath } from "@/lib/public-slugs";
import { inputClass, selectClass } from "./admin-ui";
import styles from "./dashboard.module.css";

type History = Awaited<ReturnType<typeof getAdminDownloadHistory>>;
type Filters = Pick<History, "view" | "role" | "q" | "page">;
type Sort = "likes" | "views";

export function dashboardHref(filters: Filters, sort: Sort, anchor = "download-history") {
  const query = new URLSearchParams();
  if (sort === "likes") query.set("activitySort", sort);
  if (filters.view === "access") query.set("downloadView", filters.view);
  if (filters.role) query.set("downloadRole", filters.role);
  if (filters.q) query.set("downloadQ", filters.q);
  if (filters.page > 1) query.set("downloadPage", String(filters.page));
  return `/admin${query.size ? "?" + query.toString() : ""}#${anchor}`;
}

const stamp = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
});

export function DownloadHistory({ history, locale, typeLabels, activitySort }: {
  history: History;
  locale: Locale;
  typeLabels: Record<ToolType, string>;
  activitySort: Sort;
}) {
  const { q, role, view, page, pages, total, rows } = history;
  const en = locale === "en";
  const href = (overrides: Partial<Filters>) => dashboardHref({ ...history, page: 1, ...overrides }, activitySort);
  const search = en ? "Nickname, ID suffix or product" : "搜索昵称、账号 ID 尾号或产品";
  const heading = en ? "Product downloads" : "产品下载明细";
  const tabs = { responses: en ? "Download responses" : "下载响应", access: en ? "Access history" : "授权记录" };
  const kinds = {
    public: en ? "Public link" : "公开链接",
    protected: en ? "Protected download" : "受保护下载",
    access: en ? "Access granted" : "已授权",
  };
  const linkStyle = "font-semibold text-[var(--marketing-accent)] underline-offset-4 hover:underline";
  return (
    <section id="download-history" aria-labelledby="download-title" className="surface-panel mt-8 scroll-mt-20 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="download-title" className="text-xl font-semibold">{heading}</h2>
        <nav className="flex flex-wrap gap-2" aria-label={en ? "Record type" : "记录类型"}>
          {(["responses", "access"] as const).map(tab => (
            <Link key={tab} href={href({ view: tab })} prefetch={false} aria-current={view === tab ? "page" : undefined}
              className={`rounded-full border px-4 py-2 text-sm font-semibold ${view === tab
                ? "border-transparent bg-[var(--marketing-accent)] text-white" : "border-[var(--enhe-border)]"}`}>
              {tabs[tab]}
            </Link>
          ))}
        </nav>
      </div>
      <p className="mt-3 text-sm leading-6 text-[var(--marketing-muted)]">
        {view === "access"
          ? en ? "Each entry passed the access check. File delivery can still fail. Do not add these entries to responses."
            : "含历史记录。通过权限检查后仍可能交付失败，同一次请求可能也出现在下载响应中。"
          : en ? "ENHE prepared a file or redirect. Completion on the device or an external site cannot be confirmed."
            : "本站已准备好文件或跳转链接。无法确认用户是否在设备或网盘上完成下载。"}
      </p>
      <form key={JSON.stringify([q, role, view])} method="get" action="/admin#download-history" className={styles.downloadFilters}>
        {activitySort === "likes" && <input type="hidden" name="activitySort" value="likes" />}
        <input type="hidden" name="downloadView" value={view} />
        <input type="search" name="downloadQ" aria-label={search} placeholder={search} defaultValue={q} maxLength={80} className={inputClass} />
        <select name="downloadRole" aria-label={en ? "Account role" : "账号角色"} defaultValue={role ?? ""} className={selectClass}>
          <option value="">{en ? "All roles" : "全部角色"}</option>
          <option value="user">{en ? "Users" : "普通用户"}</option>
          <option value="admin">{en ? "Admins" : "管理员"}</option>
        </select>
        <button className="bg-[var(--marketing-accent)] px-5 py-2 text-sm font-semibold text-white" type="submit">{en ? "Filter" : "筛选"}</button>
        {(q || role) && <Link href={href({ role: undefined, q: "" })} prefetch={false} className="self-center text-sm underline underline-offset-4">
          {en ? "Clear filters" : "清除筛选"}
        </Link>}
      </form>
      {rows.length ? (
        <table className={styles.downloadTable} aria-label={heading}>
          <thead><tr>
            <th scope="col">{en ? "Account" : "下载账号"}</th>
            <th scope="col">{en ? "Product" : "产品"}</th>
            <th scope="col">{en ? "Record" : "记录类型"}</th>
            <th scope="col">{en ? "Time (UTC+8)" : "时间（北京时间）"}</th>
          </tr></thead>
          <tbody>
            {rows.map(({ id, user, tool, createdAt, kind }) => {
              const product = en && tool?.englishName?.trim() || tool?.name;
              return (
                <tr key={id}>
                  <td>
                    {user ? <>
                      <Link href={`/admin/users/${encodeURIComponent(user.id)}`} prefetch={false} className={linkStyle}>
                        {user.nickname?.trim() || (en ? "Unnamed account" : "未设置昵称")}
                      </Link>
                      <small>{user.role === "admin" ? (en ? "Admin" : "管理员") : (en ? "User" : "普通用户")} · #{user.id.slice(-8)}</small>
                    </> : (en ? "Unlinked" : "未关联账号")}
                  </td>
                  <td>
                    {tool ? <>
                      {tool.status === "published"
                        ? <Link href={buildCanonicalToolPath(tool, locale)} prefetch={false} className={linkStyle}>{product}</Link>
                        : <span>{product} · {en ? "Unpublished" : "未上架"}</span>}
                      <small>{typeLabels[tool.type]}</small>
                    </> : (en ? "Product unavailable" : "产品已移除")}
                  </td>
                  <td>{kinds[kind]}</td>
                  <td><time dateTime={createdAt.toISOString()}>{stamp.format(createdAt)}</time></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : <p className="py-6 text-center text-sm">{en ? "No matching records" : "暂无匹配的记录"}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <span>{en ? `${total} records · Page ${page} of ${pages} (UTC+8)` : `共 ${total} 条 · 第 ${page} / ${pages} 页 · 北京时间`}</span>
        {pages > 1 && <nav className="flex gap-4" aria-label={en ? "Download pages" : "下载明细分页"}>
          {page > 1 && <Link href={href({ page: page - 1 })} prefetch={false} className={linkStyle}>{en ? "Previous" : "上一页"}</Link>}
          {page < pages && <Link href={href({ page: page + 1 })} prefetch={false} className={linkStyle}>{en ? "Next" : "下一页"}</Link>}
        </nav>}
      </div>
    </section>
  );
}
