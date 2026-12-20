import { Prisma } from "@prisma/client";

const events = {
  created: ["新订单，待付款", "New order awaiting payment"],
  updated: ["订单信息已变更", "Order updated"],
  method_changed: ["支付方式已变更", "Payment method changed"],
  payment_failed: ["支付入口创建失败", "Payment setup failed"],
  payment_uncertain: ["支付状态待核对", "Payment needs reconciliation"],
  paid: ["付款成功，权益已开通", "Payment received and access granted"],
  payment_after_activation: ["已开通订单收到渠道付款，请核对", "Payment after activation — review required"],
  late_after_cancel: ["已取消订单收到付款，请核对", "Payment after cancellation — review required"],
  late_after_refund: ["已退款订单收到付款，请核对", "Payment after refund — review required"],
  cancelled: ["用户取消订单", "Order cancelled by customer"],
  expired: ["订单超时未付款，已取消", "Unpaid order expired"],
  receipt_submitted: ["用户提交了订单回执", "Order receipt submitted"],
  proof_submitted: ["付款凭证待审核", "Payment proof awaiting review"],
  proof_approved: ["付款审核通过，权益已开通", "Payment approved and access granted"],
  proof_rejected: ["付款审核未通过", "Payment proof rejected"],
  refund_requested: ["新增退款申请", "Refund requested"],
  refund_processing: ["退款处理中", "Refund in progress"],
  refund_ambiguous: ["退款结果待核对", "Refund needs reconciliation"],
  refund_finalize_retry: ["渠道已退款，本站待完成处理", "Provider refunded, local processing pending"],
  refund_rejected: ["退款未通过", "Refund rejected"],
  refund_completed: ["退款已完成", "Refund completed"],
} as const;

const prefix = "admin_transaction_";
type TransactionEvent = keyof typeof events;

export function getAdminTransactionTitle(type: string) {
  if (!type.startsWith(prefix)) return;
  const event = type.slice(prefix.length);
  if (Object.hasOwn(events, event)) return events[event as TransactionEvent][1];
}

// One insert in the business transaction. A replay cannot reset an administrator's read receipt.
// Only use stored order details, never callback payloads, customer contact details or payment proofs.
export function notifyAdminTransaction(
  tx: Pick<Prisma.TransactionClient, "$executeRaw">,
  orderId: string,
  event: TransactionEvent,
  options: { refundId?: string | null; occurrence?: string } = {},
) {
  const refundId = options.refundId ?? null;
  const type = prefix + event;
  const key = JSON.stringify([orderId, type, refundId, options.occurrence ?? ""]);
  const link = refundId ? `/admin/refunds/${encodeURIComponent(refundId)}` : `/admin/orders/${encodeURIComponent(orderId)}`;

  return tx.$executeRaw(Prisma.sql`
    INSERT INTO notifications (id, user_id, type, title, content, link_url)
    SELECT 'at_' || encode(sha256(convert_to(${key} || a.id, 'UTF8')), 'hex'),
           a.id, ${type}, ${events[event][0]},
           concat_ws(' · ', '#' || o.order_no,
             left(coalesce(p.name, t.name, s.name, o.tool_price_spec_name, o.order_type::text), 100),
             '¥' || coalesce(r.amount, o.amount)::text,
             CASE o.payment_method WHEN 'wechat' THEN 'WeChat Pay' WHEN 'alipay' THEN 'Alipay' END),
           ${link}
    FROM orders o
    JOIN users buyer ON buyer.id = o.user_id AND NOT buyer.is_test_data
    JOIN users a ON a.role = 'admin' AND a.status = 'active' AND NOT a.is_test_data
    LEFT JOIN vip_plans p ON p.id = o.plan_id
    LEFT JOIN tools t ON t.id = o.tool_id
    LEFT JOIN seo_audit_offers s ON s.id = o.seo_audit_offer_id
    LEFT JOIN order_refund_records r ON r.order_id = o.id AND r.id = ${refundId}
    WHERE o.id = ${orderId} AND NOT o.is_test_data
      AND (${refundId}::text IS NULL OR r.id IS NOT NULL)
    ORDER BY a.id
    ON CONFLICT (id) DO NOTHING
  `);
}
