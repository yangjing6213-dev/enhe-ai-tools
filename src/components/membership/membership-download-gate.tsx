"use client";

import { useId, useRef } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export function MembershipDownloadGate({ locale, label, className, productId }: {
  locale: "zh" | "en";
  label?: string;
  productId?: string;
  className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const description = useId();
  const en = locale === "en";
  const membershipPath = en ? "/en/membership" : "/membership";
  const plansHref = productId ? `${membershipPath}?product=${encodeURIComponent(productId)}#member-resources` : membershipPath;
  return (
    <>
      <Button type="button" className={className} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        {label ?? (en ? "Members-only download" : "会员专享下载")}
      </Button>
      <dialog ref={dialog} className="enhe-membership-dialog" data-no-card-glow aria-labelledby={title} aria-describedby={description}>
        <h2 id={title}>{en ? "Members-only download" : "会员专享下载"}</h2>
        <p id={description}>{en
          ? "Join any plan for unlimited downloads of members-only resources while your membership is active."
          : "开通任意等级会员后，可在有效期内不限次下载会员专享资源。"}</p>
        <div className="enhe-membership-dialog-actions">
          <form method="dialog">
            <Button variant="outline" type="submit">{en ? "Close" : "关闭"}</Button>
          </form>
          <Button asChild>
            <Link href={plansHref}>{en ? "View plans" : "查看会员方案"}</Link>
          </Button>
        </div>
      </dialog>
    </>
  );
}
