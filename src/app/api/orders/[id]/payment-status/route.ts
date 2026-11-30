import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isOrderPaymentExpired } from "@/lib/order-payment-deadline";

const responseHeaders = { "Cache-Control": "private, no-store" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401, headers: responseHeaders });

  const { id } = await params;
  const order = await prisma.order.findFirst({
    where: { id, userId: user.id },
    include: { toolPurchase: true, paymentTransaction: true }
  });
  if (!order) return NextResponse.json({ message: "Order not found" }, { status: 404, headers: responseHeaders });

  const unlocked = order.orderStatus === "activated" || order.orderStatus === "paid" || Boolean(order.toolPurchase);
  const paymentExpired = order.orderStatus === "pending_payment" && isOrderPaymentExpired(order.createdAt);
  const isPendingPayment = order.orderStatus === "pending_payment" && !paymentExpired;
  const transaction = order.paymentTransaction;
  const rawResponse = transaction?.rawResponse;
  const creationState = rawResponse && typeof rawResponse === "object" && !Array.isArray(rawResponse)
    ? rawResponse.creationState
    : null;
  const paymentEntryNeedsAttention = isPendingPayment && (
    transaction?.status === "failed" || (transaction?.status === "pending" && creationState === "ambiguous")
  );
  const paymentEntryReady = isPendingPayment && !paymentEntryNeedsAttention && transaction?.status === "pending"
    && [transaction.qrCodeUrl, transaction.qrImageUrl].some(value => typeof value === "string" && value.trim().length > 0);
  return NextResponse.json({
    orderStatus: order.orderStatus,
    paymentStatus: transaction?.status ?? null,
    paymentExpired,
    unlocked,
    paymentEntryReady,
    paymentEntryNeedsAttention,
  }, { headers: responseHeaders });
}
