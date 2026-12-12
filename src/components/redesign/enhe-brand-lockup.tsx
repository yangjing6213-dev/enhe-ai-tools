import Image from "next/image";

export function EnheBrandLockup({ href, label, mobileWhite = false }: { href: string; label: string; mobileWhite?: boolean }) {
  return (
    <a className="redesign-brand-lockup" href={href} aria-label={label}>
      <picture>
        {mobileWhite ? <source media="(max-width: 767px)" srcSet="/images/brand/enhe-standard-white-plain-1024.webp" /> : null}
        <source media="(max-width: 767px), (prefers-reduced-motion: reduce)" srcSet="/images/brand/enhe-standard-black-preview.webp" />
        <Image
          className="redesign-brand-mark"
          src="/images/brand/enhe-standard-black-preview.gif"
          alt=""
          width={800}
          height={266}
          sizes="(max-width: 767px) 152px, 200px"
          loading="eager"
          unoptimized
        />
      </picture>
    </a>
  );
}
