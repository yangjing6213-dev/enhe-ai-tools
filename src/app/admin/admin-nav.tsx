"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { watchUnreadStatus } from "@/lib/watch-unread-status";

type AdminNavGroup = {
  label: string;
  items: readonly (readonly [key: string, href: string])[];
};

const transactionsChanged = "enhe:transactions-changed";
const commentsChanged = "enhe:comment-queue-changed";
const commentsRefreshed = "enhe:comment-queue-refreshed";

export function PendingCommentCount({ count, showDot }: { count: number; showDot?: boolean }) {
  const [liveCount, setLiveCount] = useState(count);
  useEffect(() => {
    const sync = (event: Event) => setLiveCount((event as CustomEvent<number>).detail);
    window.addEventListener(commentsRefreshed, sync);
    window.dispatchEvent(new Event(commentsChanged));
    return () => window.removeEventListener(commentsRefreshed, sync);
  }, [count]);
  return <>
    {showDot && liveCount > 0 && <span aria-hidden="true" className="size-2 rounded-full bg-red-500" />}
    <span aria-live="polite">{liveCount}</span>
  </>;
}

export function TransactionUnreadCount({ count, label }: { count: number; label: string }) {
  const previous = useRef(count);
  useEffect(() => {
    if (previous.current !== count) {
      previous.current = count;
      window.dispatchEvent(new Event(transactionsChanged));
    }
  }, [count]);
  return <span role="status" className="text-sm text-[var(--marketing-muted)]">{label} {count}</span>;
}

export function AdminNav({
  groups,
  labels,
  unreadLabel = "有未读交易",
  pendingLabel = "待审核",
  ariaLabel
}: {
  groups: readonly AdminNavGroup[];
  labels: Record<string, string>;
  unreadLabel?: string;
  pendingLabel?: string;
  ariaLabel: string;
}) {
  const pathname = usePathname() ?? "/admin";
  const [unread, setUnread] = useState(false);
  const [pendingComments, setPendingComments] = useState(0);
  useEffect(() => {
    // Share the menu's poll with the comments and operations pages. Never refresh a reply draft.
    const watch = () => watchUnreadStatus(setUnread, undefined, "admin", count => {
      setPendingComments(count);
      window.dispatchEvent(new CustomEvent(commentsRefreshed, { detail: count }));
    });
    let stop = watch();
    function refresh() {
      // Ignore in-flight responses from before a read receipt or review.
      stop();
      stop = watch();
    }
    window.addEventListener(transactionsChanged, refresh);
    window.addEventListener(commentsChanged, refresh);
    return () => {
      window.removeEventListener(transactionsChanged, refresh);
      window.removeEventListener(commentsChanged, refresh);
      stop();
    };
  }, []);
  const badge = unread && (
    <span className="ml-2 inline-flex items-center gap-1 text-xs font-semibold">
      <span aria-hidden="true" className="size-2 rounded-full bg-red-500" />{unreadLabel}
    </span>
  );
  const reviewBadge = pendingComments > 0 && (
    <span className="ml-2 inline-flex items-center gap-1 text-xs font-semibold">
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-red-500" />{pendingLabel} {pendingComments}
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
            {reviewBadge && items.some(([key]) => key === "comments") && <span className="group-open:hidden">{reviewBadge}</span>}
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
                    {key === "comments" && reviewBadge}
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
