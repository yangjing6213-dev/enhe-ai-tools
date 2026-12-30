import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createRefundRequestAction, submitOrderReceiptAction } from "@/app/actions";
import { FormSubmitButton } from "@/components/form-submit-button";
import { OrderDeliveryCard } from "@/components/order-delivery-card";
import { getOrderDeliveries } from "@/lib/order-delivery-service";
import { Container, SectionTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getOrderBenefitExpiry } from "@/lib/order-view";
import { wordsOrderPath, wordsPath, wordsSlug, wordsSpecName } from "@/lib/words-2027/product";
import {
  canUserRequestRefundForOrder,
  getRefundBenefitUsageScopes,
  hasExistingRefundAttempt
} from "@/lib/order-rules";
import { getPaymentProofImageSrc, isRenderablePaymentProofImage } from "@/lib/payment-proof-image";
import { reviewCompletionNotice } from "@/lib/review-copy";
import { getLocalizedStatusLabel } from "@/lib/status-labels";
import { formatCurrency } from "@/lib/utils";
import styles from "./refund.module.css";

type OrderDetailPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function OrderDetailPage({ params, searchParams }: OrderDetailPageProps) {
  const user = await requireUser();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const order = await prisma.order.findFirst({
    where: { id, userId: user.id },
    include: {
      plan: true,
      membershipGrant: { select: { startTime: true, endTime: true, status: true, firstUsedAt: true } },
      tool: true,
      paymentProof: true,
      paymentTransaction: { select: { status: true, refundRecordId: true, refundState: true } },
      refundRecords: { orderBy: { createdAt: "desc" } }
    }
  });
  if (!order) notFound();

  const isWords = order.tool?.slug === wordsSlug;
  const singleLink = isWords && order.toolPriceSpecName === wordsSpecName;
  const proofImage = getPaymentProofImageSrc(order.paymentProof);
  const expiry = order.membershipGrant?.status === "cancelled" ? "权益已撤销" :
    singleLink && order.activatedAt ? "仅限本次作品" :
    order.membershipGrant?.endTime ? order.membershipGrant.endTime.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" }) : getOrderBenefitExpiry({
    orderType: order.orderType,
    activatedAt: order.activatedAt,
    plan: order.plan
  });
  const benefitStart = order.activatedAt ?? order.paidAt ?? order.createdAt;
  const benefitUsageScopes = getRefundBenefitUsageScopes({
    orderType: order.orderType,
    orderId: order.id,
    userId: user.id,
    toolId: order.toolId,
    toolSlug: order.tool?.slug,
    toolPriceSpecName: order.toolPriceSpecName,
    planId: order.planId,
    benefitStart
  });
  const [downloadCount, usageCount, seoAuditRunCount, deliveries] = await Promise.all([
    benefitUsageScopes.downloadLog
      ? prisma.downloadLog.count({ where: benefitUsageScopes.downloadLog })
      : 0,
    benefitUsageScopes.toolUsageLog
      ? prisma.toolUsageLog.count({ where: benefitUsageScopes.toolUsageLog })
      : 0,
    benefitUsageScopes.seoAuditRun
      ? prisma.seoAuditRun.count({ where: benefitUsageScopes.seoAuditRun })
      : 0,
    getOrderDeliveries(prisma, order)
  ]);
  const hasUsedBenefits = !benefitUsageScopes.isVerifiable || Boolean(order.membershipGrant?.firstUsedAt)
    || downloadCount > 0
    || usageCount > 0
    || seoAuditRunCount > 0;
  const hasRefundAttempt = hasExistingRefundAttempt({
    paymentStatus: order.paymentTransaction?.status,
    refundRecordCount: order.refundRecords.length,
    paymentRefundRecordId: order.paymentTransaction?.refundRecordId,
    paymentRefundState: order.paymentTransaction?.refundState
  });
  const canRequestRefund = Number(order.amount) > 0 && canUserRequestRefundForOrder(order.orderStatus, hasRefundAttempt, hasUsedBenefits);
  const getRefundUnavailableMessage = () => {
    if (order.orderStatus === "refunded" || order.paymentTransaction?.status === "refunded" || order.refundRecords[0]?.status === "completed") return "本单已退款。";
    if (order.refundRecords[0]?.status === "rejected") return "本单申请已驳回，如需复核，请联系客服。";
    if (order.refundRecords[0]?.status === "pending") return "退款申请已提交，请等待管理员审核。";
    if (hasRefundAttempt) return "本单已有退款处理记录，退款处理中或需人工核对。请联系客服确认进度。";
    if (order.orderStatus === "cancelled") return "订单已取消，如有扣款疑问，请联系客服。";
    if (order.orderStatus === "pending_review" || order.orderStatus === "rejected") return "付款尚未通过审核，如已扣款，请联系客服核查。";
    if (order.orderStatus === "pending_payment") return "订单尚未完成付款。已付款但状态未更新时，请联系客服核查。";
    if (Number(order.amount) <= 0) return "本单没有可退金额。";
    if (!benefitUsageScopes.isVerifiable) return "订单权益关联异常，暂不能在线申请退款，请联系人工客服核查。";
    if (hasUsedBenefits) return "该订单权益已经使用，暂不支持在线退款申请。如需售后，请联系客服。";
    return "当前订单状态暂不支持提交售后/退款申请。";
  };
  const refundUnavailableMessage = canRequestRefund ? null : getRefundUnavailableMessage();

  return (
    <Container className="py-14">
      <SectionTitle title="订单详情" intro="查看订单状态、发货信息、付款凭证和退款进度。" />
      {query.uploaded ? (
        <div className="status-success mb-6 font-semibold">
          上传成功，订单已进入待审核状态。{reviewCompletionNotice}
        </div>
      ) : null}
      {query.refund === "requested" ? (
        <div className="status-success mb-6 font-semibold">
          售后/退款申请已提交，等待后台处理。{reviewCompletionNotice}
        </div>
      ) : null}
      {query.receipt === "sent" ? (
        <div className="status-success mb-6 font-semibold">
          用户回执已提交，管理员会通过邮件收到你的补充信息。
        </div>
      ) : null}
      <div className="surface-panel p-7">
        <div className="grid gap-4 md:grid-cols-2">
          <Info label="订单号" value={order.orderNo} />
          <Info label={isWords ? (singleLink ? "单次生成分享链接" : "原买断权益") : order.orderType === "software_download" ? "软件" : "套餐"} value={order.plan?.name ?? order.tool?.name ?? "订单项目"} />
          <Info label="金额" value={formatCurrency(order.amount.toString())} />
          <Info label="订单状态" value={getLocalizedStatusLabel("order", order.orderStatus, "zh")} />
          <Info label="付款方式" value={order.paymentMethod ?? "未选择"} />
          <Info label="凭证状态" value={getLocalizedStatusLabel("proof", order.paymentProof?.reviewStatus, "zh")} />
          <Info label="创建时间" value={order.createdAt.toLocaleString("zh-CN")} />
          <Info label="开通时间" value={order.activatedAt?.toLocaleString("zh-CN") ?? "未开通"} />
          {order.membershipGrant ? <Info label="会员生效时间" value={order.membershipGrant.startTime.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })} /> : null}
          <Info label="到期日期" value={expiry} />
        </div>

        {isWords && order.orderStatus === "activated" && !order.refundRecords.some(record => record.status !== "rejected") ? (
          <Link className="mt-6 inline-block font-bold underline" href={singleLink ? wordsOrderPath(order.id) : wordsPath}>
            {singleLink ? "返回制作页生成分享链接（请用原浏览器打开）" : "返回制作页"}
          </Link>
        ) : null}

        <section id="refund" aria-labelledby="refund-title" className={`${styles.refund} mt-6 scroll-mt-28 rounded-2xl border border-[var(--marketing-accent)]/30 p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="refund-title" className="text-lg font-semibold">售后与退款</h2>
            <Link href="/contact" className="text-sm font-semibold text-[var(--marketing-accent)] underline underline-offset-4">
              联系客服
            </Link>
          </div>
          {order.refundRecords.map((refund) => (
            <div key={refund.id} className="mt-4 rounded-xl border p-4 text-sm">
              <p className="font-semibold">{getLocalizedStatusLabel("refund", refund.status, "zh")} · {formatCurrency(refund.amount.toString())}</p>
              <p className="mt-1 text-[var(--marketing-muted)]">{refund.createdAt.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })}</p>
              <p className="mt-2 break-words">申请原因：{refund.reason}</p>
              {refund.note ? <p className="mt-2 whitespace-pre-wrap break-words">{refund.note}</p> : null}
            </div>
          ))}
          {canRequestRefund ? (
            <details className="mt-3">
              <summary className="w-fit cursor-pointer rounded-xl bg-[var(--marketing-accent)] px-5 py-3 text-sm font-semibold text-white">
                申请退款
              </summary>
              <p className="mt-4 text-sm leading-6">本单可申请全额退款 {formatCurrency(order.amount.toString())}，提交后由管理员审核。每笔订单仅能申请一次。</p>
              <form action={createRefundRequestAction} className="mt-4 grid gap-4">
                <input type="hidden" name="orderId" value={order.id} />
                <label className="grid gap-2 text-sm">
                  退款原因（必填）
                  <input name="reason" required minLength={2} maxLength={500} placeholder="请说明退款原因，至少 2 个字" className="form-control-dark text-sm" />
                </label>
                <label className="grid gap-2 text-sm">
                  退款收款信息（必填）
                  <input name="refundReceiverQr" required maxLength={1000} placeholder="填写收款信息或收款码图片地址" className="form-control-dark text-sm" />
                  <span className="text-xs text-[var(--marketing-muted)]">请勿填写支付密码、验证码或银行卡安全码。</span>
                </label>
                <label className="grid gap-2 text-sm">
                  补充说明（选填）
                  <textarea name="note" maxLength={1000} placeholder="可补充沟通记录或退款方式" className="form-control-dark min-h-24 text-sm" />
                </label>
                <p className="text-xs leading-5 text-[var(--marketing-muted)]">{reviewCompletionNotice}</p>
                <FormSubmitButton pendingLabel="提交中..." className="w-fit px-5 py-3 text-sm font-semibold">
                  提交退款申请
                </FormSubmitButton>
              </form>
            </details>
          ) : (
            <p className="mt-3 text-sm leading-6 text-[var(--marketing-muted)]">{refundUnavailableMessage}</p>
          )}
        </section>

        {deliveries.length > 0 && (
          <section aria-labelledby="delivery-title" className="mt-6">
            <h2 id="delivery-title" className="text-lg font-semibold">发货信息</h2>
            {deliveries.map(item => <OrderDeliveryCard key={item.id} delivery={item} />)}
          </section>
        )}

        {proofImage ? (
          <div className="mt-6 rounded-2xl border border-white/10 bg-white/8 p-5">
            <p className="mb-3 text-sm text-[#8B95A7]">付款截图预览</p>
            {isRenderablePaymentProofImage(proofImage) ? (
              <Image
                src={proofImage}
                alt="付款截图"
                width={720}
                height={460}
                className="max-h-[460px] w-full rounded-xl object-contain"
                unoptimized
              />
            ) : (
              <p className="break-all text-sm text-[#8B95A7]">{proofImage}</p>
            )}
          </div>
        ) : null}

        {order.paymentProof?.reviewNote ? (
          <div className="mt-6 rounded-2xl border border-white/10 bg-white/8 p-5">
            <p className="text-sm text-[#8B95A7]">审核备注</p>
            <p className="mt-2 leading-7">{order.paymentProof.reviewNote}</p>
          </div>
        ) : null}

        <div className="mt-6 rounded-2xl border border-white/10 bg-white/8 p-5">
          <h2 className="font-semibold">用户回执</h2>
          <p className="mt-2 text-sm leading-6 text-[#8B95A7]">
            可填写订单补充说明、授权账号、沟通记录、收货信息或任意售后备注，提交后会自动邮件通知管理员。
          </p>
          <form action={submitOrderReceiptAction} className="mt-5 grid gap-3">
            <input type="hidden" name="orderId" value={order.id} />
            <input type="hidden" name="submissionId" value={crypto.randomUUID()} />
            <textarea
              name="receipt"
              placeholder="请输入你的回执内容，可自由填写，不限制格式。"
              className="form-control-dark min-h-32 text-sm"
            />
            <FormSubmitButton pendingLabel="提交中..." className="w-fit px-5 py-3 text-sm font-semibold">
              提交用户回执
            </FormSubmitButton>
          </form>
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          {["pending_payment", "rejected"].includes(order.orderStatus) ? (
            <Link href={`/orders/${order.id}/pay`} className="rounded-full bg-[#050505] px-5 py-3 text-sm font-semibold text-white">
              去付款 / 重新提交凭证
            </Link>
          ) : null}
        </div>
      </div>
    </Container>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/8 p-4">
      <p className="text-xs text-[#8B95A7]">{label}</p>
      <p className="mt-2 break-all font-semibold">{value}</p>
    </div>
  );
}
