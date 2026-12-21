"use client";

import { Bell, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { Locale } from "@/lib/dictionaries";
import { companyProfile } from "@/lib/company-profile";
import type { SiteEntryNoticeConfig } from "@/lib/site-entry-notice";
import { isSiteEntryNoticeHomePath, SITE_ENTRY_NOTICE_SESSION_KEY } from "@/lib/site-entry-notice-session";
import { SiteQrCode } from "@/components/site-qr-code";
import { FavoriteSiteButton } from "@/components/favorite-site-button";
import { supportsPopoverSelector } from "./redesign/early-mobile-menu";
import styles from "./site-entry-notice.module.css";

const HomeMembershipOffer = dynamic(() => import("./membership/home-membership-offer").then(module => module.HomeMembershipOffer));

export function SiteEntryNotice({ locale, config, offerActive = false }: { locale: Locale; config: SiteEntryNoticeConfig; offerActive?: boolean }) {
  const [visible, setVisible] = useState(false);
  const [offerReady, setOfferReady] = useState(false);
  const e2eDismissed = useRef<boolean | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const pathname = usePathname();
  const isHomePath = isSiteEntryNoticeHomePath(pathname ?? "");
  const english = locale === "en";
  const title = english ? config.enTitle : config.zhTitle;
  const paragraphs = (english ? config.enBody : config.zhBody).split(/\n\s*\n/u).filter(Boolean);
  const ending = english ? config.enEnding : config.zhEnding;

  useEffect(() => {
    if ((!config.enabled && !offerActive) || !isHomePath) {
      setVisible(false);
      setOfferReady(false);
      return;
    }
    let dismissedInThisSession = false;
    try {
      if (e2eDismissed.current === null) {
        e2eDismissed.current = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname) && window.localStorage.getItem("enhe-e2e-entry-notice-dismissed-v1") === "1";
      }
      dismissedInThisSession = window.sessionStorage.getItem(SITE_ENTRY_NOTICE_SESSION_KEY) === "1";
    } catch {
      // Treat blocked storage as a fresh visit instead of preventing the page from rendering.
    }
    const showNotice = config.enabled && !e2eDismissed.current && !dismissedInThisSession;
    const showNext = () => {
      setVisible(showNotice);
      setOfferReady(!showNotice && offerActive);
    };

    // A visitor can already be using a native menu before React mounts.
    // Don't let showModal() dismiss it or interrupt the handoff to support.
    const menuOpen = () => document.documentElement.hasAttribute("data-enhe-early-menu") ||
      document.querySelector(
        '.redesign-desktop-nav details[open], .redesign-desktop-nav button[aria-expanded="true"], ' +
        '.redesign-menu-trigger[aria-expanded="true"], .site-floating-mobile-menu-toggle[aria-expanded="true"], ' +
        '.customer-support-widget[data-support-open="true"]'
      ) || (supportsPopoverSelector() && document.querySelector(".redesign-mobile-drawer:popover-open, .site-floating-mobile-menu:popover-open"));
    if ((!showNotice && !offerActive) || !menuOpen()) {
      showNext();
      return;
    }
    const observer = new MutationObserver(() => {
      if (menuOpen()) return;
      observer.disconnect();
      showNext();
    });
    observer.observe(document.documentElement, {
      subtree: true, attributeFilter: ["aria-expanded", "data-support-open", "popover", "data-enhe-early-menu", "open"], childList: true
    });
    return () => observer.disconnect();
  }, [config.enabled, config.version, isHomePath, offerActive]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (visible && config.enabled && !dialog.open && typeof dialog.showModal === "function") {
      dialog.showModal();
      titleRef.current?.focus({ preventScroll: true });
    }
    else if ((!visible || !config.enabled) && dialog.open) dialog.close();
  }, [visible, config.enabled]);

  function dismiss() {
    try {
      window.sessionStorage.setItem(SITE_ENTRY_NOTICE_SESSION_KEY, "1");
    } catch {
      // The notice can still close when session storage is unavailable.
    }
    setVisible(false);
    setOfferReady(offerActive);
  }

  function closeDialog() {
    if (dialogRef.current?.open) {
      dialogRef.current.close();
    } else {
      dismiss();
    }
  }

  if (!config.enabled || !visible) {
    return isHomePath && offerActive && offerReady ? <HomeMembershipOffer locale={locale} /> : null;
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-modal="true"
      aria-labelledby="site-entry-notice-title"
      onCancel={(event) => {
        event.preventDefault();
        closeDialog();
      }}
      onClose={dismiss}
    >
      <div className={styles.card}>
        <h2 ref={titleRef} tabIndex={-1} id="site-entry-notice-title" className={styles.title}>
          <Bell aria-hidden="true" size={22} />
          {title}
        </h2>
        <div className={styles.message}>
          {paragraphs.map((paragraph, index) => (
            <p key={paragraph} className={index === 1 || index === 3 ? styles.warning : undefined}>
              {paragraph}
            </p>
          ))}
          {ending ? <p>{ending} <a href={companyProfile.email.href}>{companyProfile.email.value}</a></p> : null}
        </div>
        <SiteQrCode locale={locale} size={112} className={styles.qr} />
        <div className={styles.favoriteWrap}>
          <FavoriteSiteButton locale={locale} showLabel className={styles.favorite} />
        </div>
      </div>
      <button
        type="button"
        className={styles.close}
        onClick={closeDialog}
        aria-label={english ? "Close announcement" : "关闭公告"}
      >
        <X aria-hidden="true" size={18} />
        <span>{english ? "Got it" : "我知道了"}</span>
      </button>
    </dialog>
  );
}
