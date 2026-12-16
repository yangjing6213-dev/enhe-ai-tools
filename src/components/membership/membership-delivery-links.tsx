"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { linkifyDownloadLinkContent } from "@/lib/tool-download-link";

export function MembershipDeliveryLinks({ toolId, locale }: { toolId: string; locale: "zh" | "en" }) {
  const [content, setContent] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const en = locale === "en";

  async function reveal() {
    setPending(true);
    setError(false);
    try {
      const response = await fetch(`/api/tools/${encodeURIComponent(toolId)}/member-links?locale=${locale}`, { method: "POST" });
      if (!response.ok) throw new Error("Member delivery unavailable.");
      const result: { content: string } = await response.json();
      setContent(result.content);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  if (content) return (
    <p className="enhe-authored-text whitespace-pre-wrap break-words" aria-live="polite">
      {linkifyDownloadLinkContent(content).map((part, index) => part.type === "link" ? (
        <a key={index} href={part.href} target="_blank" rel="nofollow noopener noreferrer" className="break-all text-[var(--marketing-accent)] underline">{part.text}</a>
      ) : <span key={index}>{part.text}</span>)}
    </p>
  );
  return (
    <div>
      <Button type="button" onClick={reveal} disabled={pending}>{pending
        ? (en ? "Loading links…" : "正在获取链接…")
        : (en ? "Show download links" : "显示下载链接")}</Button>
      {error ? <p className="mt-2 text-sm" role="alert">{en
        ? "Check that your membership is active, then try again."
        : "请确认会员有效后重试。"}</p> : null}
    </div>
  );
}
