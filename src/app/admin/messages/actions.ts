"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminTransactionInbox } from "@/lib/admin-messages";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";

async function markRead(adminId: string, selection: { id: string } | { createdAt: { lte: Date } }) {
  await prisma.notification.updateMany({
    where: { ...adminTransactionInbox(adminId), readAt: null, ...selection },
    data: { readAt: new Date() },
  });
  revalidatePath("/admin/messages");
  revalidatePath("/admin/messages/transactions");
  revalidatePath("/user");
  revalidatePath("/en/user");
}

export async function markTransactionReadAction(form: FormData) {
  const admin = await requireAdmin();
  const id = z.string().trim().min(1).max(128).parse(form.get("id"));
  await markRead(admin.id, { id });
}

export async function markAllTransactionsReadAction(form: FormData) {
  const admin = await requireAdmin();
  // Keep receipts that arrive after the displayed batch unread.
  const through = z.iso.datetime().parse(form.get("through"));
  await markRead(admin.id, { createdAt: { lte: new Date(through) } });
}
