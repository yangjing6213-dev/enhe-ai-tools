"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { parseAccountCredentials } from "@/lib/account-identity";
import { createAdminAuditCreateData, getAdminAuditRequestContext, writeAdminAuditLog } from "@/lib/admin-audit";
import { buildAdminCommentPageHref, parseAdminCommentListParams } from "@/lib/admin-list";
import { notifyAdminTransaction } from "@/lib/admin-transaction-notifications";
import { getNotificationInboxWhere } from "@/lib/notification-history";
import { trackAnalyticsEvent } from "@/lib/analytics";
import { prisma } from "@/lib/db";
import { createOrderNo } from "@/lib/order";
import { isAccountServiceCheckoutPaused } from "@/lib/account-service-sales";
import { wordsPath, wordsSlug } from "@/lib/words-2027/product";
import {
  assertLoginNotLimited,
  assertRegistrationNotLimited,
  getCurrentUser,
  hashPassword,
  recordLoginAttempt,
  refreshHeaderUserCookieSnapshot,
  requireAdmin,
  requireUser,
  signInUser,
  signOutUser,
  updatePasswordAndRevokeSessions,
  verifyPassword
} from "@/lib/auth";
import { assertValidCsrfToken } from "@/lib/csrf";
import {
  sendAdminLoginSecurityEmail,
  sendNewOrderAdminEmail,
  sendOrderReceiptAdminEmail,
  sendPaymentReviewAdminEmail,
  sendRefundRequestAdminEmail
} from "@/lib/admin-email-notifications";
import { sendUserFlowAdminEmail } from "@/lib/user-flow-admin-email";
import { activateVipForOrder, lockVipEntitlementUser } from "@/lib/membership";
import {
  buildCreatorMessageNotification,
  buildCreatorMessageReplyNotification,
  buildPaymentReviewNotification,
  buildRefundRequestNotification
} from "@/lib/notification-messages";
import { createUserNotification } from "@/lib/notifications";
import {
  canUserCancelOrder,
  canUserRequestRefundForOrder,
  getRefundBenefitUsageScopes,
  hasExistingRefundAttempt,
  normalizeRefundRecordAmount
} from "@/lib/order-rules";
import { isPasswordWithinBcryptLimit, validatePasswordChangeInput } from "@/lib/password";
import { getCurrentLocale } from "@/lib/i18n";
import { buildCanonicalToolPath } from "@/lib/public-slugs";
import { buildLocalePath } from "@/lib/seo";
import { resolveToolOrderPriceSpec } from "@/lib/tool-price-specs";
import { resolveSafeReturnPath } from "@/lib/safe-return-path";
import { membershipReturnPath } from "@/lib/membership-navigation";
import { hasReachedCreatorMessageLimit, normalizeCreatorMessage } from "@/lib/creator-contact";
import { isValidAvatarFile, MAX_AVATAR_FILE_BYTES } from "@/lib/avatar-file";
import { getDefaultAvatar } from "@/lib/default-avatar";
import { saveUploadedFile } from "@/lib/storage";
import { isAiWorkflowPurchaseReady } from "@/lib/ai-workflows/rules";

export async function registerAction(formData: FormData) {
  const locale = await getCurrentLocale();
  const defaultReturnTo = buildLocalePath("/user", locale);
  const returnTo = resolveSafeReturnPath(formData.get("returnTo"), defaultReturnTo);
  await assertValidCsrfToken(formData.get("csrfToken"));
  let input: ReturnType<typeof parseAccountCredentials>;
  let nickname: string;
  let gender: "male" | "female" | "unspecified";
  try {
    input = parseAccountCredentials({
      identifier: formData.get("email"),
      password: formData.get("password")
    });
    nickname = z.string().trim().min(1).max(40).parse(formData.get("nickname"));
    gender = z.enum(["male", "female", "unspecified"]).parse(formData.get("gender") ?? "unspecified");
    z.string().refine(isPasswordWithinBcryptLimit, "Password must be at most 72 UTF-8 bytes.").parse(input.password);
  } catch {
    const params = new URLSearchParams({ message: "invalid", returnTo });
    redirect(`${buildLocalePath("/login", locale)}?${params.toString()}`);
  }
  try {
    await assertRegistrationNotLimited(input.identifier);
  } catch (error) {
    if (error instanceof Error && error.message === "REGISTER_LIMITED") {
      const params = new URLSearchParams({ message: "register-limited", returnTo });
      redirect(`${buildLocalePath("/login", locale)}?${params.toString()}`);
    }
    throw error;
  }
  const exists = await prisma.user.findUnique({ where: { email: input.identifier } });
  if (exists) {
    const params = new URLSearchParams({ message: "account-exists", returnTo });
    redirect(`${buildLocalePath("/login", locale)}?${params.toString()}`);
  }

  const user = await prisma.user.create({
    data: {
      email: input.identifier,
      passwordHash: await hashPassword(input.password),
      nickname,
      avatar: getDefaultAvatar(crypto.randomUUID(), gender)
    }
  });
  try {
    await trackAnalyticsEvent({
      eventName: "registration_completed",
      path: buildLocalePath("/register", locale),
      entityType: "user",
      entityId: user.id,
      userId: user.id,
      metadata: { locale, registrationMethod: "password" },
    });
  } catch {
    // Account creation has succeeded; analytics must not prevent sign-in.
  }
  await signInUser(user.id);
  redirect(returnTo);
}

export async function loginAction(formData: FormData) {
  const locale = await getCurrentLocale();
  const defaultReturnTo = buildLocalePath("/user", locale);
  const returnTo = resolveSafeReturnPath(formData.get("returnTo"), defaultReturnTo);
  await assertValidCsrfToken(formData.get("csrfToken"));
  let input: ReturnType<typeof parseAccountCredentials>;
  try {
    input = parseAccountCredentials({
      identifier: formData.get("email"),
      password: formData.get("password")
    });
  } catch {
    const params = new URLSearchParams({ message: "invalid", returnTo });
    redirect(`${buildLocalePath("/login", locale)}?${params.toString()}`);
  }
  let attemptId: string;
  try {
    attemptId = await assertLoginNotLimited(input.identifier);
  } catch (e) {
    if (e instanceof Error && e.message === "LOGIN_LIMITED") {
      const params = new URLSearchParams({ message: "login-limited", returnTo });
      redirect(`${buildLocalePath("/login", locale)}?${params.toString()}`);
    }
    throw e;
  }
  const user = await prisma.user.findUnique({ where: { email: input.identifier } });
  if (user?.status === "active" && user.googleSubject) {
    await recordLoginAttempt(input.identifier, false, attemptId);
    const params = new URLSearchParams({ message: "google-login-required", returnTo });
    redirect(`${buildLocalePath("/login", locale)}?${params.toString()}`);
  }
  if (!user || user.status !== "active" || !(await verifyPassword(input.password, user.passwordHash))) {
    await recordLoginAttempt(input.identifier, false, attemptId);
    const params = new URLSearchParams({ message: "invalid", returnTo });
    redirect(`${buildLocalePath("/login", locale)}?${params.toString()}`);
  }
  await recordLoginAttempt(input.identifier, true, attemptId);
  await signInUser(user.id);
  if (user.role === "admin") {
    const requestInfo = await getRequestSecurityInfo();
    await sendAdminLoginSecurityEmail({
      userId: user.id,
      adminLabel: user.email ?? user.nickname ?? user.id,
      ip: requestInfo.ip,
      userAgent: requestInfo.userAgent
    });
  }
  redirect(resolvePostLoginDestination(user.role, returnTo, defaultReturnTo));
}

function resolvePostLoginDestination(
  role: "admin" | "user",
  returnTo: string,
  defaultReturnTo: string,
) {
  const normalizedReturnTo = normalizeEnglishAdminReturnPath(returnTo);
  const isAdminReturnPath =
    normalizedReturnTo === "/admin" ||
    normalizedReturnTo.startsWith("/admin/");

  if (role === "admin") {
    return isAdminReturnPath ? normalizedReturnTo : membershipReturnPath(normalizedReturnTo) ?? "/admin";
  }
  return isAdminReturnPath ? defaultReturnTo : normalizedReturnTo;
}

function normalizeEnglishAdminReturnPath(returnTo: string) {
  if (returnTo !== "/en/admin" && !returnTo.startsWith("/en/admin/")) return returnTo;

  const destination = new URL(returnTo, "https://enhe.invalid");
  destination.pathname = destination.pathname.replace(/^\/en(?=\/admin(?:\/|$))/, "");
  destination.searchParams.set("locale", "en");
  return `${destination.pathname}${destination.search}${destination.hash}`;
}

export async function logoutAction() {
  const locale = await getCurrentLocale();
  await signOutUser();
  redirect(buildLocalePath("/", locale));
}

export async function changePasswordAction(formData: FormData) {
  const locale = await getCurrentLocale();
  const user = await requireUser();
  if (user.googleSubject) {
    redirect(`${buildLocalePath("/user", locale)}?password=google-managed`);
  }
  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  const validation = validatePasswordChangeInput(currentPassword, newPassword, confirmPassword);

  if (!validation.ok) {
    redirect(`${buildLocalePath("/user", locale)}?password=${encodeURIComponent(validation.message)}`);
  }

  const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
  if (!dbUser || !(await verifyPassword(currentPassword, dbUser.passwordHash))) {
    redirect(`${buildLocalePath("/user", locale)}?password=${encodeURIComponent("当前密码不正确")}`);
  }

  await updatePasswordAndRevokeSessions(user.id, newPassword);
  await signInUser(user.id);

  redirect(`${buildLocalePath("/user", locale)}?password=changed`);
}

export async function updateNewsletterSettingsAction(formData: FormData) {
  const locale = await getCurrentLocale();
  const user = await requireUser();
  const newsletterEmail = String(formData.get("newsletterEmail") ?? "").trim() || null;
  const acceptEmailUpdates = formData.get("acceptEmailUpdates") === "true" || !!newsletterEmail;
  await prisma.user.update({
    where: { id: user.id },
    data: { newsletterEmail, acceptEmailUpdates }
  });
  revalidatePath(buildLocalePath("/user", locale));
  redirect(`${buildLocalePath("/user", locale)}?settings=saved`);
}

export async function createSoftwareDownloadOrderAction(formData: FormData) {
  const locale = await getCurrentLocale();
  const user = await requireUser();
  const toolId = z.string().min(1).parse(formData.get("toolId"));
  const requestedPriceSpecId = String(formData.get("priceSpecId") ?? "").trim() || null;
  const paymentMethod = z.enum(["alipay", "wechat"]).parse(formData.get("paymentMethod") ?? "alipay");
  const tool = await prisma.tool.findFirst({
    where: { id: toolId, type: { in: ["software", "online", "skill_learning", "ai_skill", "ai_workflow", "ai_model", "comfyui_workflow"] }, status: "published" },
    include: {
      priceSpecs: { where: { status: "active" }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      aiWorkflowCandidate: true
    }
  });
  if (!tool) throw new Error("工具或服务不存在，或尚未发布");
  if (tool.slug === wordsSlug) redirect(wordsPath);
  if (tool.isMemberOnly) redirect(`${buildCanonicalToolPath(tool, locale)}?download=membership-required`);
  const selectedPriceSpec = resolveToolOrderPriceSpec(tool.priceSpecs, requestedPriceSpecId);
  if (tool.type === "ai_workflow" && (tool.priceSpecs.length > 0 || selectedPriceSpec)) {
    throw new Error("AI 工作流不能通过额外购买方案绕过已确认价格。");
  }
  const fallbackOrderAmount = tool.type === "software" || tool.type === "ai_skill" || tool.type === "ai_workflow" || tool.type === "ai_model" || tool.type === "comfyui_workflow" ? tool.downloadPrice : 0;
  const orderAmount = selectedPriceSpec?.price ?? fallbackOrderAmount;
  if (tool.type === "ai_workflow" && !isAiWorkflowPurchaseReady({
    candidateStatus: tool.aiWorkflowCandidate?.status ?? "",
    candidateFileId: tool.aiWorkflowCandidate?.fileId ?? null,
    toolFileId: tool.downloadFileId,
    isDownloadPaid: tool.isDownloadPaid,
    downloadPrice: Number(tool.downloadPrice),
    priceDecision: tool.aiWorkflowCandidate?.priceDecision ?? null,
    confirmedPrice: Number(tool.aiWorkflowCandidate?.confirmedPrice ?? 0),
  })) throw new Error("该 AI 工作流尚未完成价格确认或交付版本归档。");
  const redirectTarget = `/api/tools/${tool.id}/download`;
  const isPaidSoftware = (tool.type === "software" || tool.type === "ai_model" || tool.type === "comfyui_workflow") && tool.isDownloadPaid && Number(orderAmount) > 0;
  const isPaidAiSkill = tool.type === "ai_skill" && tool.isDownloadPaid && Number(orderAmount) > 0;
  const isPaidAiWorkflow = tool.type === "ai_workflow" && tool.isDownloadPaid && Number(orderAmount) > 0;
  const isPaidAccountService = tool.type === "online" && Number(orderAmount) > 0;
  const isPaidCourse = tool.type === "skill_learning" && Number(orderAmount) > 0;
  if (!isPaidSoftware && !isPaidAiSkill && !isPaidAiWorkflow && !isPaidAccountService && !isPaidCourse) {
    redirect(redirectTarget);
  }

  const existingPurchase = tool.type === "ai_workflow"
    ? await prisma.aiWorkflowVersionPurchase.findFirst({
        where: {
          userId: user.id,
          toolId: tool.id,
          fileId: tool.downloadFileId ?? "",
          order: { is: {
            orderStatus: "activated",
            refundRecords: { none: { status: "pending" } },
            OR: [
              { paymentTransaction: { is: null } },
              { paymentTransaction: { is: { refundState: null } } },
              { paymentTransaction: { is: { refundState: "provider_rejected" } } },
            ],
          } },
        },
        select: { id: true },
      })
    : await prisma.toolPurchase.findUnique({
        where: { userId_toolId: { userId: user.id, toolId: tool.id } }
      });
  if (existingPurchase) redirect(redirectTarget);
  if (isAccountServiceCheckoutPaused(tool)) redirect(`${buildCanonicalToolPath(tool, locale)}#tool-purchase`);

  const order = await prisma.$transaction(async (tx) => {
    const created = await tx.order.create({
      data: {
        orderNo: createOrderNo(),
        userId: user.id,
        toolId: tool.id,
        toolFileId: tool.downloadFileId,
        toolPriceSpecId: selectedPriceSpec?.id ?? null,
        toolPriceSpecName: selectedPriceSpec?.name ?? null,
        orderType: "software_download",
        amount: orderAmount,
        paymentMethod,
        orderStatus: "pending_payment"
      }
    });
    await notifyAdminTransaction(tx, created.id, "created");
    return created;
  });
  await trackAnalyticsEvent({
    eventName: "create_order",
    path: buildCanonicalToolPath(tool, locale),
    entityType: "order",
    entityId: order.id,
    userId: user.id,
    metadata: {
      orderType: "software_download",
      toolType: tool.type,
      toolId: tool.id,
      priceSpecId: selectedPriceSpec?.id ?? null,
      priceSpecName: selectedPriceSpec?.name ?? null,
      amount: orderAmount.toString()
    }
  });
  await sendUserFlowAdminEmail(() => sendNewOrderAdminEmail(order.id), "order_created");
  redirect(`/orders/${order.id}/pay`);
}

export async function cancelOrderAction(formData: FormData) {
  const locale = await getCurrentLocale();
  const user = await requireUser();
  const orderId = z.string().min(1).parse(formData.get("orderId"));
  const order = await prisma.order.findFirst({ where: { id: orderId, userId: user.id } });
  if (!order) throw new Error("订单不存在。");
  if (!canUserCancelOrder(order.orderStatus)) {
    throw new Error("当前订单状态不允许取消。");
  }

  await prisma.$transaction(async (tx) => {
    const cancelled = await tx.order.updateMany({
      where: {
        id: order.id,
        userId: user.id,
        orderStatus: { in: ["pending_payment", "pending_review", "rejected"] },
        paidAt: null,
        activatedAt: null,
        OR: [
          { paymentTransaction: { is: null } },
          { paymentTransaction: { is: { status: { in: ["pending", "failed"] } } } },
        ],
      },
      data: { orderStatus: "cancelled" }
    });
    if (cancelled.count !== 1) throw new Error("订单状态已经更新，请刷新后查看，不能重复取消。");
    await notifyAdminTransaction(tx, order.id, "cancelled");
  });

  revalidatePath(buildLocalePath("/user", locale));
  redirect(`${buildLocalePath("/user", locale)}?order=cancelled`);
}

export async function createRefundRequestAction(formData: FormData) {
  const locale = await getCurrentLocale();
  const user = await requireUser();
  const orderId = z.string().min(1).parse(formData.get("orderId"));
  const reason = z.string().min(2, "请填写售后/退款原因").max(500).parse(formData.get("reason"));
  const note = z.string().max(1000).optional().parse(String(formData.get("note") ?? "") || undefined);
  const refundReceiverQr = z.string().min(1, "请填写或粘贴退款收款码图片地址。").max(1000).parse(formData.get("refundReceiverQr"));
  const order = await prisma.$transaction(async (tx) => {
    await lockVipEntitlementUser(tx, user.id);
    const lockedOrders = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT id
      FROM orders
      WHERE id = ${orderId}
        AND user_id = ${user.id}
      FOR UPDATE
    `);
    if (lockedOrders.length !== 1) throw new Error("订单不存在。");

    const currentOrder = await tx.order.findFirst({
      where: { id: orderId, userId: user.id },
      include: {
        refundRecords: { select: { id: true }, take: 1 },
        tool: { select: { slug: true } },
        membershipGrant: { select: { firstUsedAt: true } },
        paymentTransaction: { select: { status: true, refundRecordId: true, refundState: true } },
      }
    });
    if (!currentOrder) throw new Error("订单不存在。");

    const benefitStart = currentOrder.activatedAt ?? currentOrder.paidAt ?? currentOrder.createdAt;
    const benefitUsageScopes = getRefundBenefitUsageScopes({
      orderType: currentOrder.orderType,
      orderId: currentOrder.id,
      userId: user.id,
      toolId: currentOrder.toolId,
      toolSlug: currentOrder.tool?.slug,
      toolPriceSpecName: currentOrder.toolPriceSpecName,
      planId: currentOrder.planId,
      benefitStart
    });
    if (!benefitUsageScopes.isVerifiable) {
      throw new Error("ORDER_ENTITLEMENT_SCOPE_INVALID");
    }
    let downloadCount = 0;
    let usageCount = 0;
    let seoAuditRunCount = 0;
    if (benefitUsageScopes.downloadLog) {
      downloadCount = await tx.downloadLog.count({
        where: benefitUsageScopes.downloadLog
      });
    }
    if (benefitUsageScopes.toolUsageLog) {
      usageCount = await tx.toolUsageLog.count({
        where: benefitUsageScopes.toolUsageLog
      });
    }
    if (benefitUsageScopes.seoAuditRun) {
      seoAuditRunCount = await tx.seoAuditRun.count({
        where: benefitUsageScopes.seoAuditRun
      });
    }

    const hasUsedBenefits = Boolean(currentOrder.membershipGrant?.firstUsedAt) || downloadCount > 0 || usageCount > 0 || seoAuditRunCount > 0;
    const hasExistingRefund = hasExistingRefundAttempt({
      refundRecordCount: currentOrder.refundRecords.length,
      paymentStatus: currentOrder.paymentTransaction?.status,
      paymentRefundRecordId: currentOrder.paymentTransaction?.refundRecordId,
      paymentRefundState: currentOrder.paymentTransaction?.refundState
    });
    if (!canUserRequestRefundForOrder(currentOrder.orderStatus, hasExistingRefund, hasUsedBenefits)) {
      throw new Error("当前订单状态不允许申请售后/退款，或已经提交过申请。");
    }

    const amount = normalizeRefundRecordAmount(
      currentOrder.amount.toString(),
      Number(currentOrder.amount),
    );
    const refund = await tx.orderRefundRecord.create({
      data: {
        orderId: currentOrder.id,
        requesterId: user.id,
        amount,
        status: "pending",
        reason,
        note,
        refundReceiverQr
      }
    });
    await notifyAdminTransaction(tx, currentOrder.id, "refund_requested", { refundId: refund.id });
    return { id: currentOrder.id, orderNo: currentOrder.orderNo };
  });
  await trackAnalyticsEvent({
    eventName: "refund_request_submitted",
    path: `/orders/${order.id}`,
    entityType: "order",
    entityId: order.id,
    userId: user.id,
    metadata: { reason }
  });
  await createUserNotification(
    user.id,
    buildRefundRequestNotification({ orderId: order.id, orderNo: order.orderNo })
  );
  await sendRefundRequestAdminEmail(order.id, { reason, note });

  revalidatePath(`/orders/${order.id}`);
  revalidatePath(buildLocalePath("/user", locale));
  redirect(`/orders/${order.id}?refund=requested`);
}

export async function submitOrderReceiptAction(formData: FormData) {
  const locale = await getCurrentLocale();
  const user = await requireUser();
  const orderId = z.string().min(1).parse(formData.get("orderId"));
  const receipt = String(formData.get("receipt") ?? "");
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId: user.id },
    select: { id: true }
  });
  if (!order) throw new Error("订单不存在。");

  const occurrence = createHash("sha256")
    .update(JSON.stringify([formData.get("submissionId"), receipt])).digest("hex");
  await notifyAdminTransaction(prisma, order.id, "receipt_submitted", { occurrence });
  await sendUserFlowAdminEmail(() => sendOrderReceiptAdminEmail(order.id, {
    receipt,
    actorLabel: user.email ?? user.nickname ?? user.id
  }), "order_receipt_submitted");
  await trackAnalyticsEvent({
    eventName: "order_receipt_submitted",
    path: `/orders/${order.id}`,
    entityType: "order",
    entityId: order.id,
    userId: user.id,
    metadata: { receiptLength: receipt.length }
  });

  revalidatePath(`/orders/${order.id}`);
  redirect(`/orders/${order.id}?receipt=sent`);
}

export async function markNotificationReadAction(formData: FormData) {
  const locale = await getCurrentLocale();
  const user = await requireUser();
  const id = z.string().min(1).parse(formData.get("id"));
  await prisma.notification.updateMany({
    where: { ...getNotificationInboxWhere(user), id, readAt: null },
    data: { readAt: new Date() }
  });
  revalidatePath(buildLocalePath("/user", locale));
}

export async function markAllNotificationsReadAction(_formData?: FormData) {
  const locale = await getCurrentLocale();
  const user = await requireUser();
  await prisma.notification.updateMany({
    where: { ...getNotificationInboxWhere(user), readAt: null },
    data: { readAt: new Date() }
  });
  revalidatePath(buildLocalePath("/user", locale));
}

export async function createCommentAction(formData: FormData) {
  const locale = await getCurrentLocale();
  const user = await requireUser();
  const toolId = z.string().min(1).parse(formData.get("toolId"));
  const content = z.string().min(2).max(1000).parse(formData.get("content"));
  const rating = z.coerce.number().int().min(1).max(5).parse(formData.get("rating"));
  const tool = await prisma.$transaction(async (tx) => {
    const comment = await tx.comment.create({
      data: { userId: user.id, toolId, content, rating, status: "pending" },
      select: {
        id: true,
        user: { select: { isTestData: true } },
        tool: { select: { slug: true, name: true, englishName: true, type: true } },
      },
    });
    if (comment.user.isTestData) return comment.tool;

    // Keep unmoderated text and the author's contact details out of the inbox.
    const admins = await tx.user.findMany({
      where: { role: "admin", status: "active", isTestData: false }, select: { id: true },
    });
    if (admins.length) {
      await tx.notification.createMany({
        data: admins.map(({ id }) => ({
          userId: id, type: "admin_comment_review", title: "新评论待审核",
          content: comment.tool.name,
          linkUrl: `/admin/comments?commentId=${encodeURIComponent(comment.id)}`,
        })),
      });
    }
    return comment.tool;
  });
  revalidatePath(buildCanonicalToolPath(tool, locale));
  revalidatePath("/admin/comments");
  revalidatePath("/admin/messages");
}

export async function sendCreatorMessageAction(
  _previousState: { status: "idle" | "success" | "error"; message: string },
  formData: FormData,
): Promise<{ status: "idle" | "success" | "error"; message: string }> {
  const locale = await getCurrentLocale();
  const user = await requireUser(locale);
  const toolId = z.string().min(1).parse(formData.get("toolId"));
  const message = normalizeCreatorMessage(formData.get("content"));
  if (!message) {
    return {
      status: "error",
      message: locale === "en" ? "Enter a message between 2 and 1,000 characters." : "请输入 2 到 1000 个字的留言。",
    };
  }

  const tool = await prisma.tool.findUnique({
    where: { id: toolId },
    select: {
      id: true,
      slug: true,
      name: true,
      englishName: true,
      type: true,
      status: true,
      creatorId: true,
      creator: { select: { nickname: true } },
    },
  });
  if (!tool || (tool.type !== "software" && tool.type !== "ai_skill" && tool.type !== "ai_model" && tool.type !== "comfyui_workflow") || tool.status !== "published" || !tool.creatorId) {
    return { status: "error", message: locale === "en" ? "This creator cannot be contacted for this product." : "该产品暂未开放创作者联系。" };
  }
  if (tool.creatorId === user.id) {
    return { status: "error", message: locale === "en" ? "You cannot contact yourself." : "不能向自己发送联系消息。" };
  }

  const sentToday = await prisma.notification.count({
    where: {
      senderId: user.id,
      type: "creator_message",
      createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    },
  });
  if (hasReachedCreatorMessageLimit(sentToday)) {
    return { status: "error", message: locale === "en" ? "You have reached the daily contact-message limit." : "今天发送的创作者联系消息已达到上限。" };
  }

  const senderName = user.nickname?.trim() || (locale === "en" ? "ENHE user" : "ENHE 用户");
  await createUserNotification(
    tool.creatorId,
    buildCreatorMessageNotification({
      senderId: user.id,
      senderName,
      productName: locale === "en" ? (tool.englishName?.trim() || tool.name) : tool.name,
      message,
      linkUrl: buildCanonicalToolPath(tool, locale),
    }),
  );
  revalidatePath(buildLocalePath("/user", locale));
  return { status: "success", message: locale === "en" ? "Your message was sent to the creator." : "留言已发送给创作者。" };
}

export async function replyToCreatorMessageAction(
  _previousState: { status: "idle" | "success" | "error"; message: string },
  formData: FormData,
): Promise<{ status: "idle" | "success" | "error"; message: string }> {
  const locale = await getCurrentLocale();
  const user = await requireUser(locale);
  const notificationId = z.string().min(1).parse(formData.get("notificationId"));
  const message = normalizeCreatorMessage(formData.get("content"));
  if (!message) return { status: "error", message: locale === "en" ? "Enter a reply between 2 and 1,000 characters." : "请输入 2 到 1000 个字的回复。" };

  const original = await prisma.notification.findFirst({
    where: { id: notificationId, userId: user.id, type: "creator_message", senderId: { not: null } },
    select: { id: true, senderId: true, content: true },
  });
  if (!original?.senderId) return { status: "error", message: locale === "en" ? "This creator message is unavailable for reply." : "这条创作者留言无法回复。" };

  const repliedToday = await prisma.notification.count({
    where: { senderId: user.id, type: "creator_message_reply", createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
  });
  if (hasReachedCreatorMessageLimit(repliedToday)) return { status: "error", message: locale === "en" ? "You have reached the daily reply limit." : "今天发送的站内回复已达到上限。" };

  const productName = original.content.match(/^产品：(.+)$/m)?.[1]?.trim() || (locale === "en" ? "a product" : "相关产品");
  const senderName = user.nickname?.trim() || (locale === "en" ? "ENHE user" : "ENHE 用户");
  await prisma.$transaction(async (tx) => {
    await createUserNotification(original.senderId!, buildCreatorMessageReplyNotification({ senderId: user.id, senderName, productName, message }), tx);
    await tx.notification.updateMany({ where: { id: original.id, userId: user.id, readAt: null }, data: { readAt: new Date() } });
  });
  revalidatePath(buildLocalePath("/user", locale));
  return { status: "success", message: locale === "en" ? "Your reply was sent and the message was marked as read." : "回复已发送，原留言已标记为已读。" };
}

export async function updateUserProfileAction(formData: FormData) {
  const locale = await getCurrentLocale();
  const user = await requireUser(locale);
  const nickname = z.string().trim().min(1).max(40).parse(formData.get("nickname"));
  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: { nickname },
    select: { email: true, nickname: true, role: true }
  });
  await refreshHeaderUserCookieSnapshot(updatedUser);
  revalidatePath(buildLocalePath("/user", locale));
  redirect(`${buildLocalePath("/user", locale)}?profile=saved`);
}

export async function updateUserAvatarAction(formData: FormData) {
  const locale = await getCurrentLocale();
  const user = await requireUser(locale);
  const avatarValue = formData.get("avatar");
  if (!(avatarValue instanceof File) || !(await isValidAvatarFile(avatarValue))) {
    redirect(`${buildLocalePath("/user", locale)}?profile=avatar-invalid`);
  }

  const stored = await saveUploadedFile(avatarValue, {
    folder: "user-avatars",
    maxBytes: MAX_AVATAR_FILE_BYTES,
    access: "public"
  });
  if (!stored.fileUrl) throw new Error("Avatar upload did not produce a public URL.");

  await prisma.user.update({ where: { id: user.id }, data: { avatar: stored.fileUrl } });
  revalidatePath(buildLocalePath("/user", locale));
  redirect(`${buildLocalePath("/user", locale)}?profile=saved`);
}

export async function reviewPaymentProofAction(formData: FormData) {
  const admin = await requireAdmin();
  const orderId = z.string().min(1).parse(formData.get("orderId"));
  const decision = z.enum(["approved", "rejected"]).parse(formData.get("decision"));
  const reviewNote = z.string().optional().parse(formData.get("reviewNote") ?? undefined);
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { id: true, userId: true, orderNo: true } });
  const proof = await prisma.paymentProof.findUnique({ where: { orderId }, select: { id: true, updatedAt: true, reviewStatus: true } });
  if (!proof) throw new Error("付款记录不存在。");
  if (!order) throw new Error("订单不存在。");
  if (formData.get("proofUpdatedAt") !== proof.updatedAt.toISOString() || proof.reviewStatus === "approved") {
    throw new Error("付款凭证或订单状态已变化，请刷新后重新核对。");
  }

  if (decision === "approved") {
    await activateVipForOrder(orderId, admin.id, reviewNote, proof.updatedAt);
  } else {
    if (proof.reviewStatus === "rejected") redirect(`/admin/payments/${proof.id}?review=rejected`);
    await prisma.$transaction([
      prisma.order.update({ where: { id: orderId, orderStatus: "pending_review" }, data: { orderStatus: "rejected" } }),
      prisma.paymentProof.update({
        where: { orderId, reviewStatus: "pending", updatedAt: proof.updatedAt },
        data: { reviewStatus: "rejected", reviewerId: admin.id, reviewedAt: new Date(), reviewNote }
      }),
      notifyAdminTransaction(prisma, orderId, "proof_rejected", { occurrence: proof.updatedAt.toISOString() }),
    ]);
  }
  await createUserNotification(
    order.userId,
    buildPaymentReviewNotification({ orderId: order.id, orderNo: order.orderNo, decision, reviewNote })
  );
  await sendPaymentReviewAdminEmail(order.id, {
    decision,
    actorLabel: admin.email ?? admin.nickname ?? admin.id,
    note: reviewNote
  });
  await trackAnalyticsEvent({
    eventName: decision === "approved" ? "payment_review_approved" : "payment_review_rejected",
    path: `/admin/payments/${proof.id}`,
    entityType: "order",
    entityId: orderId,
    userId: order.userId,
    metadata: { decision, adminId: admin.id }
  });
  await writeAdminAuditLog({
    adminId: admin.id,
    action: "payment.review",
    targetType: "order",
    targetId: orderId,
    summary: "Reviewed payment proof.",
    metadata: { decision, reviewNote }
  });
  revalidatePath("/admin/payments");
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath(`/orders/${orderId}`);
  redirect(`/admin/payments/${proof.id}?review=${decision}`);
}

export async function updateCommentStatusAction(formData: FormData) {
  const admin = await requireAdmin();
  const id = z.string().min(1).parse(formData.get("id"));
  const status = z.enum(["approved", "rejected"]).parse(formData.get("status"));
  const expectedStatus = z.enum(["pending", "approved", "rejected"]).parse(formData.get("expectedStatus"));
  const context = await getAdminAuditRequestContext();
  const reviewed = await prisma.$transaction(async (tx) => {
    if (expectedStatus === status) return null;
    const result = await tx.comment.updateMany({
      where: { id, status: expectedStatus },
      data: { status, ...(status === "approved" ? {} : { showOnHomepage: false }) }
    });
    if (!result.count) return null;
    await tx.adminAuditLog.create({
      data: createAdminAuditCreateData({
        adminId: admin.id,
        action: "comment.status.update",
        targetType: "comment",
        targetId: id,
        summary: "Updated comment review status.",
        metadata: { previousStatus: expectedStatus, status },
      }, context),
    });
    return tx.comment.findUniqueOrThrow({
      where: { id },
      select: { tool: { select: { slug: true, name: true, englishName: true, type: true } } },
    });
  });
  revalidatePath("/admin/comments");
  revalidatePath("/admin/messages");
  if (reviewed) {
    revalidatePath("/");
    revalidatePath("/en");
    revalidatePath(buildCanonicalToolPath(reviewed.tool, "zh"));
    revalidatePath(buildCanonicalToolPath(reviewed.tool, "en"));
  }
  // A filtered list drops the reviewed row. Confirm the outcome above the remaining queue.
  const filters = parseAdminCommentListParams(Object.fromEntries(new URLSearchParams(String(formData.get("filters") ?? ""))));
  if (!reviewed || filters.status) {
    const { q, pinned, page } = filters;
    const href = buildAdminCommentPageHref({ q, pinned, status: filters.status }, page);
    redirect(`${href}&review=${reviewed ? status : "changed"}#review-result`);
  }
}

export async function deleteCommentAction(formData: FormData) {
  const admin = await requireAdmin();
  const id = z.string().min(1).parse(formData.get("id"));
  const deleted = await prisma.comment.delete({
    where: { id },
    include: { tool: { select: { slug: true, name: true, englishName: true, type: true } } }
  });
  await writeAdminAuditLog({
    adminId: admin.id,
    action: "comment.delete",
    targetType: "comment",
    targetId: id,
    summary: "Permanently deleted a comment.",
    metadata: { toolId: deleted.toolId }
  });
  revalidatePath("/admin/comments");
  revalidatePath("/admin/messages");
  revalidatePath("/");
  revalidatePath("/en");
  revalidatePath(buildCanonicalToolPath(deleted.tool, "zh"));
  revalidatePath(buildCanonicalToolPath(deleted.tool, "en"));
}

export async function deletePublicCommentAction(formData: FormData) {
  const locale = await getCurrentLocale();
  const user = await requireUser();
  const id = z.string().min(1).parse(formData.get("id"));
  const comment = await prisma.comment.findUnique({
    where: { id },
    select: {
      userId: true,
      status: true,
      tool: { select: { slug: true, name: true, englishName: true, type: true } },
    },
  });
  if (!comment || comment.status === "deleted") throw new Error("COMMENT_NOT_AVAILABLE");

  const isAdmin = user.role === "admin";
  if (!isAdmin && comment.userId !== user.id) throw new Error("COMMENT_DELETE_FORBIDDEN");
  const deleted = await prisma.comment.updateMany({
    where: { id, status: { not: "deleted" }, ...(isAdmin ? {} : { userId: user.id }) },
    data: { status: "deleted", showOnHomepage: false, isPinned: false },
  });
  if (deleted.count !== 1) throw new Error("COMMENT_NOT_AVAILABLE");

  if (isAdmin) {
    await writeAdminAuditLog({
      adminId: user.id,
      action: "comment.soft_delete",
      targetType: "comment",
      targetId: id,
      summary: "Soft-deleted a public comment.",
    });
  }
  revalidatePath("/admin/comments");
  revalidatePath("/admin/messages");
  revalidatePath("/");
  revalidatePath("/en");
  revalidatePath(buildCanonicalToolPath(comment.tool, "zh"));
  revalidatePath(buildCanonicalToolPath(comment.tool, "en"));
  revalidatePath(buildLocalePath("/user", locale));
}

export async function updateCommentHomepageDisplayAction(formData: FormData) {
  const admin = await requireAdmin();
  const id = z.string().min(1).parse(formData.get("id"));
  const showOnHomepage = z.enum(["true", "false"]).parse(formData.get("showOnHomepage")) === "true";
  const result = await prisma.comment.updateMany({
    where: { id, ...(showOnHomepage ? { status: "approved" as const } : {}) },
    data: { showOnHomepage }
  });

  if (result.count > 0) {
    await writeAdminAuditLog({
      adminId: admin.id,
      action: "comment.homepage_display.update",
      targetType: "comment",
      targetId: id,
      summary: "Updated homepage comment display state.",
      metadata: { showOnHomepage }
    });
  }

  revalidatePath("/admin/comments");
  revalidatePath("/");
  revalidatePath("/en");
}

export async function updateCommentPinAction(formData: FormData) {
  const admin = await requireAdmin();
  const id = z.string().min(1).parse(formData.get("id"));
  const isPinned = String(formData.get("isPinned")) === "true";
  const comment = await prisma.comment.update({ where: { id }, data: { isPinned }, include: { tool: true } });
  await writeAdminAuditLog({
    adminId: admin.id,
    action: "comment.pin.update",
    targetType: "comment",
    targetId: id,
    summary: "Updated comment pin state.",
    metadata: { isPinned, toolId: comment.toolId }
  });
  revalidatePath("/admin/comments");
  revalidatePath(buildCanonicalToolPath(comment.tool, "zh"));
}

export async function saveAdminCommentReplyAction(formData: FormData) {
  const admin = await requireAdmin();
  const locale = await getCurrentLocale();
  const id = z.string().min(1).parse(formData.get("id"));
  const reply = z.string().trim().min(2).max(1000).parse(formData.get("reply"));
  const comment = await prisma.comment.findUnique({
    where: { id },
    select: {
      status: true,
      tool: { select: { id: true, slug: true, name: true, englishName: true, type: true } },
    },
  });
  if (!comment) throw new Error("COMMENT_NOT_FOUND");
  if (comment.status !== "approved") throw new Error("COMMENT_NOT_APPROVED");

  await prisma.comment.update({
    where: { id },
    data: { adminReply: reply, adminReplyAt: new Date() },
  });
  await writeAdminAuditLog({
    adminId: admin.id,
    action: "comment.admin_reply.save",
    targetType: "comment",
    targetId: id,
    summary: "Saved an administrator reply to a user comment.",
    metadata: { toolId: comment.tool.id },
  });

  revalidatePath("/admin/comments");
  revalidatePath(buildCanonicalToolPath(comment.tool, locale));
}

export async function getSessionSnapshot() {
  const user = await getCurrentUser();
  return user;
}

async function getRequestSecurityInfo() {
  const headerStore = await headers();
  return {
    ip: headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    userAgent: headerStore.get("user-agent")
  };
}
