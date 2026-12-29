import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getNotificationInboxWhere } from "@/lib/notification-history";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStoreHeaders = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { hasUnread: false },
      { status: 401, headers: noStoreHeaders },
    );
  }

  const scope = new URL(request.url).searchParams.get("scope");
  const adminScope = scope === "admin" || scope === "transactions";
  if (adminScope && user.role !== "admin") {
    return NextResponse.json({ hasUnread: false }, { headers: noStoreHeaders });
  }
  const [unreadCount, pendingComments] = await Promise.all([
    prisma.notification.count({
      where: {
        ...getNotificationInboxWhere(user), readAt: null,
        ...(adminScope ? { type: { startsWith: "admin_transaction_" } } : {}),
      },
    }),
    scope === "admin" ? prisma.comment.count({ where: { status: "pending" } }) : undefined,
  ]);

  return NextResponse.json(
    { hasUnread: unreadCount > 0, pendingComments, ...(user.role === "admin" ? { refresh: true } : {}) },
    { headers: noStoreHeaders },
  );
}
