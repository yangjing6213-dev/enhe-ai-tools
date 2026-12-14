"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

type Locale = "zh" | "en";

function plansPath(locale: Locale) {
  return locale === "en" ? "/en/membership" : "/membership";
}

function message(locale: Locale) {
  return locale === "en" ? "This is VIP content. Join VIP to download it." : "该内容属于 VIP 内容，请开通 VIP 后下载。";
}

export function ForumVipLink({ locale, children }: { locale: Locale; children?: ReactNode }) {
  return (
    <a href={plansPath(locale)} data-forum-vip-download="" aria-haspopup="dialog" onClick={(event) => {
      const dialog = document.getElementById("forum-vip-download") as HTMLDialogElement | null;
      if (dialog?.showModal) {
        event.preventDefault();
        dialog.showModal();
      } else if (!window.confirm(message(locale))) {
        event.preventDefault();
      }
    }}>
      {children ?? (locale === "en" ? "VIP download" : "VIP 下载")}
    </a>
  );
}

export function ForumVipDialog({ locale, postId, signedIn }: { locale: Locale; postId: string; signedIn: boolean }) {
  const en = locale === "en";
  const prefix = en ? "/en" : "";
  const returnTo = encodeURIComponent(`${prefix}/forum/${postId}`);
  return (
    <dialog className="enhe-membership-dialog" id="forum-vip-download" aria-labelledby="forum-vip-title" aria-describedby="forum-vip-description" data-no-card-glow suppressHydrationWarning>
      <h2 id="forum-vip-title">{en ? "VIP membership required" : "VIP 专享下载"}</h2>
      <p id="forum-vip-description">{message(locale)}</p>
      <div className="enhe-membership-dialog-actions">
        <form method="dialog">
          <Button variant="outline" type="submit">{en ? "Close" : "关闭"}</Button>
        </form>
        {!signedIn && <Button asChild variant="outline"><a href={`${prefix}/login?returnTo=${returnTo}`}>{en ? "Sign in" : "登录"}</a></Button>}
        <Button asChild><a href={plansPath(locale)}>{en ? "Join VIP" : "开通 VIP"}</a></Button>
      </div>
    </dialog>
  );
}
