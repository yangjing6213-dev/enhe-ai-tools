import Image from "next/image";
import { Download, PackageCheck } from "lucide-react";
import type { Delivery } from "@/lib/order-delivery-service";
import type { Locale } from "@/lib/i18n";

export function OrderDeliveryCard({ delivery, locale = "zh", compact = false }: {
  delivery: Delivery;
  locale?: Locale;
  compact?: boolean;
}) {
  const en = locale === "en";
  return (
    <article id={delivery.id} className={compact
      ? "mt-3 min-w-0 border-t pt-3 text-[var(--marketing-text)]"
      : "mt-4 min-w-0 scroll-mt-28 rounded-xl border p-4 target:border-[var(--marketing-accent)]"}>
      {!compact && (
        <header className="flex flex-wrap items-center gap-2 text-sm">
          <PackageCheck size={18} aria-hidden className="text-[var(--marketing-accent)]" />
          <strong>{en ? "Delivered" : "已发货"}</strong>
          <time dateTime={delivery.createdAt.toISOString()} className="text-xs text-[var(--marketing-muted)]">
            {delivery.createdAt.toLocaleString(en ? "en-US" : "zh-CN", { timeZone: "Asia/Shanghai" })}
          </time>
        </header>
      )}
      {delivery.unavailable && <p role="alert" className="mt-3 text-sm">
        {en ? "This delivery is unavailable. Please contact support." : "暂时无法读取发货信息，请联系客服核查。"}
      </p>}
      {delivery.message && <p className="mt-3 whitespace-pre-wrap text-sm leading-7 [overflow-wrap:anywhere]">{delivery.message}</p>}
      {delivery.attachments.length > 0 && (
        <ul className="mt-3 grid min-w-0 gap-3">
          {delivery.attachments.map(file => {
            const url = `/api/order-deliveries/${delivery.id}/${file.id}`;
            return (
              <li key={file.id} className="min-w-0 rounded-xl border p-3">
                {file.mimeType.startsWith("image/") && (
                  <Image src={url} alt={file.fileName} unoptimized width={640} height={400}
                    className="mb-2 max-h-64 w-auto max-w-full rounded-lg object-contain" />
                )}
                {file.mimeType.startsWith("video/") && (
                  <video controls playsInline preload="none" aria-label={file.fileName} src={url}
                    className="mb-2 max-h-80 w-full max-w-xl rounded-lg bg-black" />
                )}
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                  <span className="min-w-0 break-all">{file.fileName} <span className="text-xs text-[var(--marketing-muted)]">
                    {file.fileSize >= 1024 * 1024 ? (file.fileSize / 1024 / 1024).toFixed(1) + " MB" : Math.ceil(file.fileSize / 1024) + " KB"}
                  </span></span>
                  <a href={url + "?download=1"} download={file.fileName}
                    aria-label={`${en ? "Download" : "下载"} ${file.fileName}`}
                    className="inline-flex min-h-10 items-center gap-1 font-semibold text-[var(--marketing-accent)]">
                    <Download size={16} aria-hidden />{en ? "Download" : "下载"}
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}
