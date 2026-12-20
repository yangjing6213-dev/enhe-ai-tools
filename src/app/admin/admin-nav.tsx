"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { watchUnreadStatus } from "@/lib/watch-unread-status";

type AdminNavGroup = {
  label: string;
  items: readonly (readonly [key: string, href: string])[];
};

export function AdminNav({
  groups,
  labels,
  unreadLabel = "有未读交易",
  ariaLabel
}: {
  groups: readonly AdminNavGroup[];
  labels: Record<string, string>;
  unreadLabel?: string;
  ariaLabel: string;
}) {
  const pathname = usePathname() ?? "/admin";
  const [unread, setUnread] = useState(false);
  useEffect(() => watchUnreadStatus(setUnread, undefined, "transactions"), []);
  const badge = unread && (
    <span className="ml-2 inline-flex items-center gap-1 text-xs font-semibold">
      <span aria-hidden="true" className="size-2 rounded-full bg-red-500" />{unreadLabel}
    </span>
  );
  let activeHref = "";
  for (const { items } of groups) {
    for (const [, href] of items) {
      const matches = pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`));
      if (matches && href.length > activeHref.length) activeHref = href;
    }
  }

  return (
    <nav className="admin-nav w-full" aria-label={ariaLabel}>
      {groups.map(({ label, items }) => (
        <details key={label} className="group" open={items.some(([, href]) => href === activeHref)}>
          <summary className="min-h-11 cursor-pointer rounded-md px-3 py-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2">
            {label}
            {badge && items.some(([key]) => key === "messages") && <span className="group-open:hidden">{badge}</span>}
          </summary>
          <ul className="admin-nav-list flex list-none flex-col">
            {items.map(([key, href]) => {
              const isActive = href === activeHref;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    className={`admin-nav-link flex w-full${isActive ? " is-active" : ""}`}
                    aria-current={isActive ? "page" : undefined}
                  >
                    {labels[key] ?? key}
                    {key === "messages" && badge}
                  </Link>
                </li>
              );
            })}
          </ul>
        </details>
      ))}
    </nav>
  );
}
