import { NextResponse } from "next/server";

const loaders: Record<string, () => Promise<{ coverBase64: string }>> = {
  "newyear-card": () => import("@/lib/product-covers/newyear-card"),
  "table-cleaner": () => import("@/lib/product-covers/table-cleaner"),
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const load = loaders[slug];
  if (!load) return new NextResponse("Not found", { status: 404 });
  const { coverBase64 } = await load();
  return new NextResponse(Buffer.from(coverBase64, "base64"), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
