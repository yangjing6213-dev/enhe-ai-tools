import { revalidatePath } from "next/cache";
import { getAdminAuditRequestContext } from "@/lib/admin-audit";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isForumMediaSameOriginRequest } from "@/lib/forum-media";
import { deliveryMaxBytes, DeliveryError } from "@/lib/order-delivery";
import { sendOrderDelivery } from "@/lib/order-delivery-service";

const headers = { "Cache-Control": "private, no-store" };
const fail = (error: string, status: number) => Response.json({ error }, { status, headers });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isForumMediaSameOriginRequest(request)) return fail("请从本站订单详情页发货。", 403);
  const admin = await getCurrentUser();
  if (!admin) return fail("登录已过期，请重新登录。", 401);
  if (admin.role !== "admin") return fail("仅管理员可发货。", 403);
  const size = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(size) || size <= 0) return fail("无法确认上传大小，请重新选择文件。", 411);
  if (size > deliveryMaxBytes + 1024 * 1024) return fail("附件合计不能超过 100 MB。", 413);
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data;")) return fail("请使用发货表单。", 415);
  const { id: orderId } = await params;
  const form = await request.formData().catch(() => null);
  if (!form) return fail("未收到完整附件，请重新上传。", 400);

  let id: string;
  try {
    id = await sendOrderDelivery(prisma, admin.id, orderId, form, await getAdminAuditRequestContext());
  } catch (error) {
    if (error instanceof DeliveryError) return fail(error.message, 400);
    console.error("[order-delivery] Failed to confirm delivery", error instanceof Error ? error.name : "unknown");
    return fail("暂时无法确认发货结果，请核对发货记录后重试。", 500);
  }
  for (const path of [`/admin/orders/${orderId}`, `/orders/${orderId}`, "/user", "/en/user", "/user/messages", "/en/user/messages"]) {
    revalidatePath(path);
  }
  if (request.headers.get("accept")?.includes("text/html")) {
    return new Response(null, { status: 303, headers: { ...headers, Location: `/admin/orders/${encodeURIComponent(orderId)}?sent=${id}#shipping` } });
  }
  return Response.json({ id }, { headers });
}
