import Link from "next/link";
import Image from "next/image";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Container, SectionTitle } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PaymentQrCode } from "@/components/payment-qr-code";
import { ZpayPaymentStatusPoller } from "@/components/zpay-payment-status-poller";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { expireUnpaidOrder } from "@/lib/order-expiry";
import { isOrderPaymentExpired } from "@/lib/order-payment-deadline";
import { getMembershipPlan } from "@/lib/membership-plans";
import { getOrderPaymentPresentation } from "@/lib/order-payment-presentation";
import { wordsOrderPath, wordsPath, wordsSlug, wordsSpecName } from "@/lib/words-2027/product";
import { buildCanonicalToolPath } from "@/lib/public-slugs";
import { formatCurrency } from "@/lib/utils";
import { getLocalizedStatusLabel } from "@/lib/status-labels";
import { getZpayPaymentErrorCopy } from "@/lib/zpay-payment-copy";
import { ensureZpayPaymentForOrder, type ZpayPaymentView } from "@/lib/zpay-orders";

type PayPageProps = {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ existingChannel?: string }>;
};

export default async function PayPage({ params, searchParams }: PayPageProps) {
  const { id } = await params;
  const user = await requireUser(undefined, `/orders/${id}/pay`);
  const reuseNotice = (await searchParams)?.existingChannel === "1";
  const requestHeaders = await headers();
  const clientIp =
    requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    requestHeaders.get("x-real-ip")?.trim() ||
    "127.0.0.1";
  const order = await prisma.order.findFirst({
    where: { id, userId: user.id },
    include: {
      plan: true,
      tool: true,
      seoAuditOffer: true,
      toolPurchase: true,
      seoAuditCredit: true,
      seoAuditSubscriptionOrder: true,
      paymentTransaction: true,
    }
  });
  if (!order) notFound();

  if (order.orderStatus === "pending_payment" && isOrderPaymentExpired(order.createdAt)) {
    await expireUnpaidOrder(order.id);
    const current = await prisma.order.findUnique({ where: { id: order.id }, select: { orderStatus: true, paymentTransaction: true } });
    if (current) Object.assign(order, current);
  }

  let zpayPayment: ZpayPaymentView | null = null;
  let zpayError: string | null = null;
  let isPaymentPreparing = false;
  const isCurrentMembershipPlan = order.orderType === "vip" && Boolean(getMembershipPlan(order.planId));
  const isWords = order.tool?.slug === wordsSlug;
  const singleLink = isWords && order.toolPriceSpecName === wordsSpecName;
  const toolHref = isWords
    ? (singleLink ? wordsOrderPath(order.id) : wordsPath)
    : order.tool ? `${buildCanonicalToolPath(order.tool, "zh")}#download-links` : null;
  const presentation = getOrderPaymentPresentation({
    isWords,
    singleLink,
    isCurrentMembershipPlan,
    orderType: order.orderType,
    orderStatus: order.orderStatus,
    hasToolPurchase: Boolean(order.toolPurchase),
    hasSeoAuditCredit: Boolean(order.seoAuditCredit),
    hasSeoAuditSubscriptionOrder: Boolean(order.seoAuditSubscriptionOrder),
  });
  const isTerminalUnpayable = order.orderStatus === "cancelled" || order.orderStatus === "refunded";

  if (order.orderStatus === "cancelled") {
    zpayError = order.paymentTransaction?.status === "paid"
      ? "ZPAY_PAYMENT_AFTER_CANCEL_RECONCILIATION"
      : "ZPAY_ORDER_CANCELLED";
  }

  if (presentation.isZpayPayable && !presentation.isUnlocked && !isTerminalUnpayable) {
    try {
      zpayPayment = await ensureZpayPaymentForOrder({ orderId: order.id, userId: user.id, clientIp });
    } catch (error) {
      if (error instanceof Error && error.message === "ZPAY_PAYMENT_CREATION_IN_PROGRESS") {
        isPaymentPreparing = true;
      } else {
        zpayError = error instanceof Error ? error.message : "支付订单创建失败。";
      }
    }
  } else if (order.paymentTransaction && !isTerminalUnpayable) {
    zpayPayment = {
      transaction: order.paymentTransaction,
      displayUrl: order.paymentTransaction.qrImageUrl ?? order.paymentTransaction.qrCodeUrl ?? order.paymentTransaction.payUrl ?? order.paymentTransaction.payUrl2,
      displayImageUrl: order.paymentTransaction.qrImageUrl,
      payUrl: order.paymentTransaction.payUrl ?? order.paymentTransaction.payUrl2,
      qrcodeUrl: order.paymentTransaction.qrCodeUrl
    };
  }
  const paymentErrorCopy = zpayError ? getZpayPaymentErrorCopy(zpayError, order.orderNo) : null;

  const isWechatPayment = zpayPayment
    ? zpayPayment.transaction.paymentType === "wxpay"
    : order.paymentMethod === "wechat";
  const userAgent = requestHeaders.get("user-agent") ?? "";
  const mobile = /Android|iPhone|iPad|iPod|Mobile|MicroMessenger|AlipayClient/i.test(userAgent);
  // The second URL launches WeChat H5 from a mobile browser. In WeChat
  // itself the standard cashier handles the embedded payment flow.
  const wechatH5Url = isWechatPayment && mobile && !/MicroMessenger/i.test(userAgent)
    ? zpayPayment?.transaction.payUrl2?.trim()
    : null;
  const checkoutUrl = [
    wechatH5Url,
    zpayPayment?.payUrl,
    isWechatPayment ? null : zpayPayment?.qrcodeUrl,
  ].map(url => url?.trim()).find(url => url && URL.canParse(url) && (
    /^https:\/\//i.test(url) || (isWechatPayment ? /^weixin:\/\//i : /^alipays?:\/\//i).test(url)
  ));
  const returnGuide = (isWechatPayment ? "微信显示支付成功后，请点「完成」。" : "") +
    (mobile ? "若未自动返回，请切回本页查看付款结果，请勿重复付款。" : "付款后电脑上的订单页面会自动更新。");
  const paymentChannelCopy = isWechatPayment
    ? {
        methodLabel: "微信支付",
        guide: (mobile
          ? (checkoutUrl ? "请打开微信收银台，或保存二维码后用微信扫一扫识别。" : "请保存二维码后用微信扫一扫识别。")
          : "请使用微信扫码完成支付。") + returnGuide,
        checkoutLabel: "打开微信收银台"
      }
    : {
        methodLabel: "支付宝",
        guide: (checkoutUrl ? "请使用支付宝扫码或打开收银台完成支付。" : "请使用支付宝扫码完成支付。") + returnGuide,
        checkoutLabel: "打开支付宝收银台"
      };

  return (
    <Container className="py-14">
      <SectionTitle
        title="订单支付"
        intro={
          paymentErrorCopy
            ? "请根据下方提示处理当前订单。"
            : isPaymentPreparing
              ? "正在生成当前订单的支付二维码，请稍候。"
              : `请使用当前订单二维码完成支付。${presentation.paymentCompletionText}`
        }
      />

      {reuseNotice ? <p className="mb-4 text-sm" role="status">此订单已经生成支付入口，继续使用原支付方式。要更换方式，可前往<Link href="/user#orders" className="underline">我的订单</Link>取消后重新选择。</p> : null}
      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <Card className="surface-panel gap-0 !border-border !bg-card p-7 text-card-foreground">
          <p className="text-sm text-muted-foreground">订单号</p>
          <h1 className="mt-2 break-all text-2xl font-black text-[var(--marketing-accent)]">{order.orderNo}</h1>

          <div className="mt-7 grid gap-4">
            <Info label="项目" value={order.tool?.name ?? order.seoAuditOffer?.name ?? order.plan?.name ?? "订单项目"} />
            {order.toolPriceSpecName ? <Info label="规格" value={order.toolPriceSpecName} /> : null}
            <Info label="类型" value={presentation.typeLabel} />
            <Info label="金额" value={formatCurrency(order.amount.toString())} />
            <Info label="订单状态" value={getLocalizedStatusLabel("order", order.orderStatus, "zh")} />
            <Info label="支付方式" value={paymentChannelCopy.methodLabel} />
          </div>
        </Card>

        <Card className="surface-panel gap-0 !border-border !bg-card p-7 text-card-foreground">
          {presentation.isUnlocked ? (
            <div>
              <h2 className="text-xl font-bold text-[var(--marketing-accent)]">{presentation.unlockedTitle}</h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                {presentation.unlockedDescription}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                {toolHref ? (
                  <Button asChild>
                    <Link href={toolHref}>{isWords ? (singleLink ? "返回制作页生成分享链接" : "返回制作页") : "查看下载链接"}</Link>
                  </Button>
                ) : isCurrentMembershipPlan ? (
                  <Button asChild><Link href="/user">查看我的会员</Link></Button>
                ) : null}
                <Button asChild variant="outline">
                  <Link href={`/orders/${order.id}`}>查看订单详情</Link>
                </Button>
              </div>
            </div>
          ) : isPaymentPreparing ? (
            <div>
              <h2 className="text-xl font-semibold text-card-foreground">支付二维码生成中</h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">生成完成后将自动显示，请保持页面打开。</p>
              <ZpayPaymentStatusPoller
                key="preparing"
                orderId={order.id}
                toolHref={toolHref}
                awaitingQr
              />
            </div>
          ) : paymentErrorCopy ? (
            <div>
              <h2 className="text-xl font-bold text-[var(--marketing-accent)]">
                {paymentErrorCopy.title}
              </h2>
              <p className="mt-3 rounded-xl border border-border bg-card p-4 text-sm leading-6 text-card-foreground">
                {paymentErrorCopy.description}
              </p>
              <p className="mt-4 text-sm leading-6 text-muted-foreground">
                {paymentErrorCopy.nextStep}
              </p>
            </div>
          ) : zpayPayment ? (
            <div>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-card-foreground">扫码支付</h2>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    二维码为当前订单动态生成，请确认金额与订单号无误后支付。
                  </p>
                </div>
              </div>

              <div className="mt-6 grid gap-5 md:grid-cols-[280px_1fr]">
                <div className="rounded-2xl border border-border bg-white p-4">
                  {zpayPayment.qrcodeUrl?.trim() ? (
                    <div className="flex aspect-square w-full items-center justify-center rounded-xl bg-slate-100 p-4 text-center text-sm text-slate-900">
                      <PaymentQrCode
                        value={zpayPayment.qrcodeUrl}
                        label={isWechatPayment ? "微信支付二维码" : "支付宝支付二维码"}
                      />
                    </div>
                  ) : zpayPayment.displayImageUrl ? (
                    <Image
                      src={zpayPayment.displayImageUrl}
                      alt="动态支付二维码"
                      width={280}
                      height={280}
                      className="aspect-square w-full rounded-xl object-contain"
                      loading="eager"
                      unoptimized
                    />
                  ) : (
                    <div className="flex aspect-square w-full items-center justify-center rounded-xl bg-slate-100 text-sm text-slate-900">
                      暂无二维码图片
                    </div>
                  )}
                </div>

                <div className="flex flex-col justify-between gap-5">
                  <div className="space-y-3 text-sm leading-6 text-muted-foreground">
                    <p>请在下单后 10 分钟内付款，超时未付款订单将自动取消。</p>
                    <p>{presentation.paymentCompletionText}</p>
                    <p>{paymentChannelCopy.guide}</p>
                    {zpayPayment.transaction.providerTradeNo ? (
                      <p className="break-all">支付订单号：{zpayPayment.transaction.providerTradeNo}</p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap gap-3">
                    {checkoutUrl ? (
                      <Button asChild>
                        {checkoutUrl === wechatH5Url ? (
                          <a href={checkoutUrl} rel="nofollow noopener" referrerPolicy="origin">
                            {paymentChannelCopy.checkoutLabel}
                          </a>
                        ) : (
                          <a
                            href={checkoutUrl}
                            target={mobile ? undefined : "_blank"}
                            rel="nofollow noopener noreferrer"
                            referrerPolicy="no-referrer"
                          >
                            {paymentChannelCopy.checkoutLabel}
                          </a>
                        )}
                      </Button>
                    ) : null}
                    <Button asChild variant="outline">
                      <Link href={`/orders/${order.id}`}>查看订单详情</Link>
                    </Button>
                  </div>
                </div>
              </div>

              <ZpayPaymentStatusPoller
                orderId={order.id}
                toolHref={toolHref}
              />
            </div>
          ) : (
            <div>
              <h2 className="text-xl font-bold text-[var(--marketing-accent)]">当前订单暂不可支付</h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                该订单状态为 {order.orderStatus}，请返回订单详情查看。
              </p>
            </div>
          )}
        </Card>
      </div>
    </Container>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-2 break-all font-semibold text-card-foreground">{value}</p>
    </div>
  );
}
