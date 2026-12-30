import Image from "next/image";

export function EnheBrandLockup({ href, label }: { href: string; label: string }) {
  return (
    <a className="redesign-brand-lockup" href={href} aria-label={label}>
      <Image
        className="redesign-brand-mark"
        src="/images/brand/enhe-ai-horizontal-color.webp"
        alt=""
        width={820}
        height={279}
        loading="eager"
        unoptimized
      />
    </a>
  );
}
