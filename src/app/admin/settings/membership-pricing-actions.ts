"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath, revalidateTag } from "next/cache";
import { createAdminAuditCreateData, getAdminAuditRequestContext } from "@/lib/admin-audit";
import { requireAdmin } from "@/lib/auth";
import { assertValidCsrfToken } from "@/lib/csrf";
import { prisma } from "@/lib/db";
import { membershipPlans } from "@/lib/membership-plans";
import { MEMBERSHIP_OFFER_KEY, parseMembershipPrice, readMembershipOfferEnabled } from "@/lib/membership-pricing";

export type MembershipPricingState = { status: "idle" | "error" | "success"; message: string };

export async function saveMembershipPricingAction(_previous: MembershipPricingState, form: FormData): Promise<MembershipPricingState> {
  const admin = await requireAdmin();
  await assertValidCsrfToken(form.get("csrfToken"));
  const prices: number[] = [];
  for (const plan of membershipPlans) {
    const price = parseMembershipPrice(form.get(plan.tier));
    if (price === null) return { status: "error", message: plan.name + "价格须在 0.01 至 99999999.99 元之间，最多两位小数。" };
    prices.push(price);
  }
  const enabled = form.get("offerEnabled") === "on";
  const context = await getAdminAuditRequestContext();
  const saved = await prisma.$transaction(async tx => {
    const ids = membershipPlans.map(plan => plan.id);
    await tx.$queryRaw(Prisma.sql`SELECT id FROM vip_plans WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`);
    const rows = await tx.vipPlan.findMany({ where: { id: { in: ids } }, select: { id: true, price: true } });
    if (rows.length !== ids.length) return false;
    const before = {
      prices: ids.map(id => Number(rows.find(row => row.id === id)?.price)),
      enabled: await readMembershipOfferEnabled(tx),
    };
    if (form.get("revision") !== [...before.prices, before.enabled].join(",")) return false;
    for (const [index, id] of ids.entries()) {
      if (prices[index] !== before.prices[index]) {
        await tx.vipPlan.update({ where: { id }, data: { price: prices[index] } });
      }
    }
    const value = String(enabled);
    await tx.siteSetting.upsert({
      where: { key: MEMBERSHIP_OFFER_KEY }, update: { value },
      create: { key: MEMBERSHIP_OFFER_KEY, value, description: "至尊会员限时特惠、首页弹窗和挂件" },
    });
    await tx.adminAuditLog.create({ data: createAdminAuditCreateData({
      adminId: admin.id, action: "membership.pricing.update", targetType: "site_setting", targetId: MEMBERSHIP_OFFER_KEY,
      summary: "Updated membership prices and campaign switch.",
      metadata: { before, after: { prices, enabled } },
    }, context) });
    return true;
  });
  if (!saved) return { status: "error", message: "套餐或价格已有变化，请刷新页面后重新核对。" };
  revalidateTag("site-settings");
  for (const path of ["/admin/settings", "/admin/plans", "/", "/en", "/membership", "/en/membership"]) revalidatePath(path);
  return { status: "success", message: "已保存会员价格和特惠设置，已生成的订单保持原价。" };
}
