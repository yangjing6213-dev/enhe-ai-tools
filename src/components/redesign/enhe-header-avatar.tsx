"use client";

import Image from "next/image";
import { useState } from "react";
import { getDefaultAvatar } from "@/lib/default-avatar";
import { MembershipCrown } from "@/components/membership/membership-marks";
import type { MembershipTier } from "@/lib/membership-plans";

export function EnheHeaderAvatar({ name, membership }: {
  name: string;
  membership?: { tier: MembershipTier; label: string };
}) {
  const [failed, setFailed] = useState(false);
  const avatar = (
    <Image
      className="redesign-header-user-avatar"
      src={failed ? getDefaultAvatar(name) : "/api/user/avatar"}
      alt=""
      width={28}
      height={28}
      unoptimized
      onError={() => setFailed(true)}
    />
  );
  return membership ? (
    <span className="enhe-member-avatar">
      {avatar}
      <MembershipCrown tier={membership.tier} label={membership.label} size={18} className="enhe-avatar-crown" />
    </span>
  ) : avatar;
}
