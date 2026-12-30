import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createRefundRequestAction, submitOrderReceiptAction } from "@/app/actions";
import { FormSubmitButton } from "@/components/form-submit-button";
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
import { getStatusLabel, orderStatusLabels, proofStatusLabels } from "@/lib/status-labels";
import { formatCurrency } from "@/lib/utils";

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
      paymentTransaction: { select: { refundRecordId: true, refundState: true } },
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
  const [downloadCount, usageCount, seoAuditRunCount] = await Promise.all([
    benefitUsageScopes.downloadLog
      ? prisma.downloadLog.count({ where: benefitUsageScopes.downloadLog })
      : 0,
    benefitUsageScopes.toolUsageLog
      ? prisma.toolUsageLog.count({ where: benefitUsageScopes.toolUsageLog })
      : 0,
    benefitUsageScopes.seoAuditRun
      ? prisma.seoAuditRun.count({ where: benefitUsageScopes.seoAuditRun })
      : 0
  ]);
  const hasUsedBenefits = !benefitUsageScopes.isVerifiable || Boolean(order.membershipGrant?.firstUsedAt)
    || downloadCount > 0
    || usageCount > 0
    || seoAuditRunCount > 0;
  const hasRefundAttempt = hasExistingRefundAttempt({
    refundRecordCount: order.refundRecords.length,
    paymentRefundRecordId: order.paymentTransaction?.refundRecordId,
    paymentRefundState: order.paymentTransaction?.refundState
  });
  const canRequestRefund = canUserRequestRefundForOrder(order.orderStatus, hasRefundAttempt, hasUsedBenefits);
  const refundUnavailableMessage = !benefitUsageScopes.isVerifiable
    ? "订单权益关联异常，暂不能在线申请退款，请联系人工客服核查。"
    : hasUsedBenefits
      ? "该订单权益已经使用，暂不支持在线退款申请。"
      : "当前订单状态暂不支持提交售后/退款申请。";

  return (
    <Container className="py-14">
      <SectionTitle title="订单详情" intro="查看订单状态、付款凭证、审核结果和权益有效期。" />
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
          <Info label="订单状态" value={getStatusLabel(orderStatusLabels, order.orderStatus)} />
          <Info label="付款方式" value={order.paymentMethod ?? "未选择"} />
          <Info label="凭证状态" value={getStatusLabel(proofStatusLabels, order.paymentProof?.reviewStatus)} />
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

        <div className="mt-6 rounded-2xl border border-white/10 bg-white/8 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">售后/退款</h2>
              <p className="mt-2 text-sm text-[#8B95A7]">已支付或已开通订单可以提交售后/退款申请，后台会人工处理。{reviewCompletionNotice}</p>
            </div>
            {order.refundRecords[0]?.status === "pending" ? (
              <span className="rounded-full border border-[var(--marketing-accent)]/30 px-3 py-1 text-xs text-[var(--marketing-accent)]">待处理</span>
            ) : null}
          </div>
          {order.refundRecords.length ? (
            <div className="mt-4 space-y-3">
              {order.refundRecords.map((refund) => (
                <div key={refund.id} className="rounded-xl border border-white/10 bg-white/6 px-4 py-3 text-sm text-[#8B95A7]">
                  <span className="font-semibold text-[#E8EEF8]">{formatCurrency(refund.amount.toString())}</span>
                  <span> · {refund.status} · {refund.reason}</span>
                  <span> · {refund.createdAt.toLocaleString("zh-CN")}</span>
                  {refund.note ? <p className="mt-2 leading-6">{refund.note}</p> : null}
                </div>
              ))}
            </div>
          ) : null}
          {canRequestRefund ? (
            <form action={createRefundRequestAction} className="mt-5 grid gap-3">
              <input type="hidden" name="orderId" value={order.id} />
              <input name="reason" required minLength={2} maxLength={500} placeholder="申请原因，例如：重复付款 / 无法使用 / 售后协商" className="form-control-dark text-sm" />
              <input name="refundReceiverQr" required maxLength={1000} placeholder="退款收款码图片地址或收款信息（必填）" className="form-control-dark text-sm" />
              <textarea name="note" maxLength={1000} placeholder="补充说明，可填写付款账号、沟通记录或退款方式" className="form-control-dark min-h-24 text-sm" />
              <p className="text-xs leading-5 text-[#8B95A7]">{reviewCompletionNotice}</p>
              <FormSubmitButton variant="secondary" pendingLabel="提交中..." className="w-fit border-[var(--marketing-accent)]/40 px-5 py-3 text-sm font-semibold text-[var(--marketing-accent)] hover:bg-[var(--marketing-accent)]/10">
                提交售后/退款申请
              </FormSubmitButton>
            </form>
          ) : !hasRefundAttempt ? (
            <p className="mt-4 text-sm text-[#8B95A7]">{refundUnavailableMessage}</p>
          ) : null}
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
