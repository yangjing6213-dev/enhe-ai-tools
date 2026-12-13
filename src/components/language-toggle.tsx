"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import SquishSwitch from "@/components/SquishSwitch";
import { localeSwitchQueryName } from "@/lib/locale-routing";
import "./language-toggle.css";

export function LanguageToggle({ locale, hrefs, label, className = "", zhLabel = "中文", compact = false, explicitLocale = false }: {
  locale: "zh" | "en"; hrefs: { zh: string; en: string }; label: string; className?: string; zhLabel?: string; compact?: boolean;
  explicitLocale?: boolean;
}) {
  const [checked, setChecked] = useState(locale === "en");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => { setChecked(locale === "en"); }, [locale]);
  useEffect(() => () => clearTimeout(timer.current), []);
  // Before hydration, middleware needs the chosen language to override an old cookie.
  function link(next: "zh" | "en") {
    const href = hrefs[next];
    if (!explicitLocale) return href;
    const [path, hash] = href.split("#");
    return `${path}${path.includes("?") ? "&" : "?"}${localeSwitchQueryName}=${next}${hash ? `#${hash}` : ""}`;
  }
  function select(event: MouseEvent<HTMLAnchorElement>, next: "zh" | "en") {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    clearTimeout(timer.current);
    document.cookie = `enhe_locale=${next}; path=/; max-age=31536000; samesite=lax`;
    if (next === locale || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (explicitLocale) {
        event.preventDefault();
        window.location.assign(hrefs[next]);
      }
      return;
    }
    event.preventDefault();
    setChecked(next === "en");
    timer.current = setTimeout(() => window.location.assign(hrefs[next]), 200);
  }
  return <span className={`enhe-language-toggle ${compact ? "is-compact" : ""} ${className}`} role="group" aria-label={label}>
    <a className="redesign-language-link" href={link("zh")} lang="zh" aria-current={locale === "zh" ? "page" : undefined} onClick={event => select(event, "zh")}>{zhLabel}</a>
    <span className="redesign-language-separator" aria-hidden="true">/</span>
    <span className="enhe-language-indicator" inert aria-hidden="true">
      <SquishSwitch checked={checked}
        trackColor="#0462c2" trackOnColor="#0462c2" thumbColor="#ffffff" thumbOnColor="#ffffff"
        width={compact ? 68 : 76} height={compact ? 32 : 38} radius={compact ? 16 : 19} speed={50} stretch={36} hoverScale={1.035} colorDuration={320} />
    </span>
    <a className="redesign-language-link" href={link("en")} lang="en" aria-current={locale === "en" ? "page" : undefined} onClick={event => select(event, "en")}>EN</a>
  </span>;
}
