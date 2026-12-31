"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Letter } from "@/lib/words-2027/letter";
import { letterStreamType, readOpenedLetter } from "@/lib/words-2027/read-opened-letter";
import { LetterScene } from "./scene";
import styles from "./shared-letter.module.css";

export function SharedLetter({ english = false }: { english?: boolean }) {
  const [letter, setLetter] = useState<Letter | null>(null);
  const [openingWithMusic, setOpeningWithMusic] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let current: AbortController;
    async function open() {
      current?.abort();
      current = new AbortController();
      const { signal } = current;
      setLetter(null);
      setOpeningWithMusic(false);
      setError("");
      const token = location.hash.slice(1);
      if (!/^[a-f0-9]{64}$/.test(token)) {
        setError(english ? "This link is incomplete. Ask the sender to share it again." : "分享链接不完整，请让对方重新发送。");
        return;
      }
      try {
        const result = await fetch("/api/words-2027/open", {
          method: "POST", cache: "no-store", credentials: "omit", signal,
          headers: {
            "Content-Type": "application/json",
            Accept: typeof ReadableStream !== "undefined" && "body" in Response.prototype ? letterStreamType : "application/json",
          },
          body: JSON.stringify({ token }),
        });
        if (signal.aborted) return;
        if (result.status === 404) { setError(english ? "This link is incomplete or the letter is no longer available." : "分享链接不完整或作品已不可用。"); return; }
        if (!result.ok) throw new Error("Unavailable");
        if (result.headers.get("X-Words-Music") === "featured") setOpeningWithMusic(true);
        const data = await readOpenedLetter(result, ticket => {
          if (!signal.aborted) setLetter(ticket);
        });
        if (!signal.aborted) setLetter(data);
      } catch {
        if (!signal.aborted) {
          setLetter(null);
          setOpeningWithMusic(false);
          setError(english ? "Check your connection and refresh the page." : "作品暂时无法打开，请检查网络后刷新页面。");
        }
      }
    }
    void open();
    window.addEventListener("hashchange", open);
    return () => {
      current.abort();
      window.removeEventListener("hashchange", open);
    };
  }, [english]);

  return (
    <div role="main" lang={english ? "en" : "zh-CN"} className={styles.viewer}>
      {(letter || openingWithMusic) && <LetterScene letter={letter} english={english} />}
      {!letter &&
        <div role="status">
          <strong>{english ? "Just for You" : "特别想对你说"}</strong>
          <p>{error || (english ? "Loading your memories…" : "正在装入回忆…")}</p>
          {error && <Link href={english ? "/en/online-tools/newyear-card" : "/online-tools/newyear-card"}>{english ? "Make my own ticket" : "制作我的电影票"}</Link>}
        </div>}
    </div>
  );
}
