"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { useSearchParams } from "next/navigation";
import { LanguageToggle } from "@/components/language-toggle";
import { newsListingNavigationEvent } from "@/lib/ai-news-listing";
import { membershipReturnPath } from "@/lib/membership-navigation";
import type { RedesignLanguageHrefs, RedesignLocale } from "./types";

function AuthLanguageToggle(props: ComponentProps<typeof LanguageToggle>) {
  const destinations = useSearchParams()?.getAll("returnTo");
  if (destinations?.length !== 1) return <LanguageToggle {...props} />;
  const zh = membershipReturnPath(destinations[0], "zh");
  const en = membershipReturnPath(destinations[0], "en");
  if (!zh || !en) return <LanguageToggle {...props} />;
  return <LanguageToggle {...props} explicitLocale hrefs={{
    zh: `${props.hrefs.zh}?returnTo=${encodeURIComponent(zh)}`,
    en: `${props.hrefs.en}?returnTo=${encodeURIComponent(en)}`,
  }} />;
}

export function EnheRedesignLanguageSwitch({
  localeHrefs,
  currentLocale,
  ariaLabel,
}: {
  localeHrefs: RedesignLanguageHrefs;
  currentLocale: RedesignLocale;
  ariaLabel: string;
}) {
  const [currentHrefs, setCurrentHrefs] = useState(localeHrefs);
  useEffect(() => {
    setCurrentHrefs(localeHrefs);
    const updateHrefs = (event: Event) => {
      setCurrentHrefs((event as CustomEvent<RedesignLanguageHrefs>).detail);
    };
    window.addEventListener(newsListingNavigationEvent, updateHrefs);
    return () => window.removeEventListener(newsListingNavigationEvent, updateHrefs);
  }, [localeHrefs]);

  const Toggle = currentHrefs.zh === "/login" || currentHrefs.zh === "/register" ? AuthLanguageToggle : LanguageToggle;
  const membership = /^\/membership(?:[?#]|$)/.test(currentHrefs.zh);
  return <Toggle compact explicitLocale={membership} locale={currentLocale} hrefs={currentHrefs} label={ariaLabel} className="redesign-language-switch" />;
}
