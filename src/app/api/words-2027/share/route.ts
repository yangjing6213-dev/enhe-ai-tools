import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fingerprint, maxShareBytes, validateLetter, type Letter } from "@/lib/words-2027/letter";
import { authorizeFreeShare, boundOrders, canExport, hasFreeAccess, isWordsOrigin, orderSelect, privateHeaders, wordsError } from "@/lib/words-2027/orders";
import { wordsPath, wordsSlug, wordsUsageId } from "@/lib/words-2027/product";
import { findShare, orderKey, readBody, receiptFor, shareInput, storedLetter, writeShared } from "@/lib/words-2027/share";

export const runtime = "nodejs";

function result(request: Request, token: string | null) {
  const origin = new URL(process.env.NEXT_PUBLIC_SITE_URL || request.url).origin;
  return Response.json({ url: token ? origin + wordsPath + "/share#" + token : null }, { headers: privateHeaders });
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return wordsError("请先登录。", 401);
  const parsed = orderKey.safeParse(new URL(request.url).searchParams.get("orderId"));
  if (!parsed.success) return wordsError("订单编号有误。", 400);
  const id = parsed.data;
  const order = await prisma.order.findFirst({ where: { id, userId: user.id }, select: orderSelect });
  if (!order || !canExport(order, user.id)) return result(request, null);
  const usage = await prisma.toolUsageLog.findUnique({ where: { id: wordsUsageId(id) }, select: { userId: true } });
  return result(request, usage?.userId === user.id ? await findShare(receiptFor(user.id, id, "")) : null);
}

const attempts = new Map<string, { count: number; until: number }>();
function isLimited(userId: string) {
  const now = Date.now();
  for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
  const record = attempts.get(userId) ?? { count: 0, until: now + 60_000 };
  attempts.set(userId, record);
  return ++record.count > 10;
}

export async function POST(request: Request) {
  if (!isWordsOrigin(request)) return wordsError("请在本站发起操作。", 403);
  const user = await getCurrentUser();
  if (!user) return wordsError("请先登录。", 401);
  const userId = user.id;
  if (isLimited(userId)) return wordsError("生成过于频繁，请稍后重试。", 429);
  if (Number(request.headers.get("content-length")) > maxShareBytes) return wordsError("作品超过 40 MB。", 413);
  const raw = await readBody(request, maxShareBytes);
  const parsed = shareInput.safeParse(raw);
  if (!parsed.success) return wordsError("作品内容不完整或文件过大。", 400);
  const { letter, orderId } = parsed.data;
  const invalid = validateLetter(letter);
  if (invalid) return wordsError(invalid, 400);
  // Preserve the exact field order on which the browser based the order fingerprint.
  const digest = await fingerprint((raw as { letter: Letter }).letter);
  const denied = () => wordsError("请核对会员状态、付款结果和原订单作品。", 403);
  if (orderId) {
    const paid = await prisma.order.findFirst({ where: { id: orderId, userId }, select: orderSelect });
    if (!paid || !canExport(paid, userId) || !(await boundOrders(prisma, userId, digest)).includes(orderId)) return denied();
  } else if (!await hasFreeAccess(userId)) return denied();

  const receipt = receiptFor(userId, orderId, digest);
  const usageId = orderId ? wordsUsageId(orderId) : wordsUsageId("free:" + receipt);
  let clean: Letter;
  try {
    clean = await storedLetter(letter);
  } catch {
    return wordsError("有照片或音乐无法读取，请检查原文件后重试。", 400);
  }
  try {
    // Prepare the images before taking locks. Recheck entitlement under the same
    // lock used for refunds and only return a link after the usage record commits.
    const token = await prisma.$transaction(async tx => {
      if (orderId) {
        await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} AND user_id = ${userId} FOR UPDATE`;
        const order = await tx.order.findFirst({ where: { id: orderId, userId }, select: orderSelect });
        if (!order || !canExport(order, userId) || !(await boundOrders(tx, userId, digest)).includes(orderId)) return null;
      } else if (!await authorizeFreeShare(userId, tx)) return null;
      const tool = await tx.tool.findFirst({ where: { slug: wordsSlug, status: "published" }, select: { id: true } });
      if (!tool) throw new Error("Tool unavailable");
      const existing = await findShare(receipt);
      await tx.toolUsageLog.upsert({ where: { id: usageId }, create: { id: usageId, userId, toolId: tool.id }, update: {} });
      return existing ?? await writeShared(receipt, { letter: clean, usageId, orderId });
    }, { timeout: 15000 });
    return token ? result(request, token) : denied();
  } catch {
    return wordsError("暂时无法保存作品，请稍后重试，不必重复付款。", 503);
  }
}
