import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { resolveFormRedirectUrlFromRequest } from "@/lib/redirect-url";
import { authorizeMemberDelivery } from "@/lib/membership";
import { getProtectedModelDeliveryContent } from "@/lib/protected-model-downloads";
import { canOpenProtectedDownloadEntry, getDownloadLinkContent } from "@/lib/tool-download-link";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
function message(message: string, status: number) {
  return NextResponse.json({ message }, { status, headers });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const origin = request.headers.get("origin");
  if (origin && origin !== resolveFormRedirectUrlFromRequest("/", request).origin) return message("请求来源无效。", 403);
  const user = await getCurrentUser();
  if (!user) return message("请登录会员账号。", 401);
  const { id } = await params;
  const tool = await prisma.tool.findFirst({
    where: {
      id, status: "published", isMemberOnly: true, deliveryMode: "link",
      type: { in: ["software", "ai_model", "comfyui_workflow"] },
    },
    select: { downloadFile: { select: { filePath: true, fileUrl: true } } },
  });
  const content = getDownloadLinkContent(tool?.downloadFile);
  if (!content || !tool?.downloadFile?.fileUrl || tool.downloadFile.filePath.replace(/\r\n?/g, "\n") !== content ||
    canOpenProtectedDownloadEntry(content)) {
    return message("暂未配置可显示的下载链接。", 404);
  }
  if (!await authorizeMemberDelivery(user.id)) return message("请开通会员后下载。", 403);
  const locale = new URL(request.url).searchParams.get("locale") === "en" ? "en" : "zh";
  return NextResponse.json({ content: getProtectedModelDeliveryContent(id, content, locale) }, { headers });
}
