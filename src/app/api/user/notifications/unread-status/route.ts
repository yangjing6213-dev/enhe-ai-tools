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

  const transactionsOnly = new URL(request.url).searchParams.get("scope") === "transactions";
  if (transactionsOnly && user.role !== "admin") {
    return NextResponse.json({ hasUnread: false }, { headers: noStoreHeaders });
  }
  const unreadCount = await prisma.notification.count({
    where: {
      ...getNotificationInboxWhere(user), readAt: null,
      ...(transactionsOnly ? { type: { startsWith: "admin_transaction_" } } : {}),
    },
  });

  return NextResponse.json(
    { hasUnread: unreadCount > 0, ...(user.role === "admin" ? { refresh: true } : {}) },
    { headers: noStoreHeaders },
  );
}
