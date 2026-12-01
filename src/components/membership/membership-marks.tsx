import Image from "next/image";
import type { MembershipTier } from "@/lib/membership-plans";
import { membershipCrownDetailImages, membershipCrownImages } from "@/lib/membership-plans";

export function MembershipCrown({ tier, label, className = "", size = 48, highResolution = false }: {
  tier: MembershipTier;
  label: string;
  className?: string;
  size?: number;
  highResolution?: boolean;
}) {
  const images = highResolution ? membershipCrownDetailImages : membershipCrownImages;
  return <Image src={images[tier]} width={size} height={size} alt={label} className={className} unoptimized />;
}

export function MemberDownloadBadge({ locale }: { locale: "zh" | "en" }) {
  const label = locale === "en" ? "Members-only download" : "会员专享下载";
  return (
    <Image
      src="/images/membership/vip-badge.webp"
      width={64}
      height={29}
      className="enhe-member-product-badge"
      alt={label}
      title={label}
      unoptimized
    />
  );
}
