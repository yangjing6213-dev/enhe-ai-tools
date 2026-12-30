"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import type { Locale } from "@/lib/dictionaries";
import { membershipOffer } from "@/lib/membership-pricing";
import { MembershipCrown } from "./membership-marks";
import styles from "./home-membership-offer.module.css";

const dismissedKey = "enhe-ultimate-offer-20261231-dismissed";

function Gift() {
  return (
    <svg className={styles.gift} aria-hidden="true" viewBox="0 0 400 124" fill="none">
      <defs>
        <linearGradient id="enhe-satin" x1="0" y1="0" x2="0.9" y2="0.45">
          <stop stopColor="#ef6e09" /><stop offset=".29" stopColor="#ffb200" />
          <stop offset=".52" stopColor="#fff594" /><stop offset=".7" stopColor="#ffd43b" /><stop offset="1" stopColor="#fb8703" />
        </linearGradient>
        <linearGradient id="enhe-wrap" x2="0.1" y2="1">
          <stop stopColor="#ff9677" /><stop offset=".32" stopColor="#ff4d2a" /><stop offset="1" stopColor="#ca1926" />
        </linearGradient>
        <linearGradient id="enhe-glint" x2=".85" y2="1">
          <stop stopColor="white" /><stop offset=".5" stopColor="#ffed58" /><stop offset="1" stopColor="#ff9b14" />
        </linearGradient>
        <path id="enhe-star" d="M0-13Q2-13 5-6L13-4Q15-3 9 4L9 12Q8 14 0 10L-8 13Q-10 12-9 5L-14-2Q-15-4-5-6Z" fill="url(#enhe-glint)" />
        <g id="enhe-loop">
          <path d="M195 71C172 22 139 19 138 44C137 68 172 76 195 71" fill="url(#enhe-satin)" />
          <path d="M187 67C162 37 147 39 147 47C147 56 159 66 187 67" fill="#cf5009" />
          <path d="M146 46C148 32 175 44 189 66C163 40 149 43 146 46" fill="#ffeb78" />
          <path d="M180 76Q146 65 122 93T49 91L61 113L35 119Q91 144 136 108T186 91Z" fill="url(#enhe-satin)" />
        </g>
      </defs>
      <g className={styles.sparkles}>
        <use href="#enhe-star" transform="translate(56 56) rotate(-14) scale(.62)" />
        <use href="#enhe-star" transform="translate(127 20) rotate(17) scale(.8)" />
        <use href="#enhe-star" transform="translate(279 26) rotate(-9) scale(1.05)" />
        <use href="#enhe-star" transform="translate(352 62) rotate(19) scale(.6)" />
        <path d="m92 54 3 8 8 3-8 3-3 8-3-8-8-3 8-3Zm217 8 4 11 10 4-10 3-4 10-3-10-10-3 10-4Z" fill="#fff5b4" />
      </g>
      <g className={styles.bow}>
        <use href="#enhe-loop" /><use href="#enhe-loop" transform="translate(400) scale(-1 1)" />
        <rect x="152" y="80" width="96" height="43" rx="5" fill="url(#enhe-wrap)" />
        <rect x="145" y="69" width="110" height="23" rx="6" fill="url(#enhe-wrap)" />
        <rect x="187" y="58" width="26" height="64" rx="8" fill="url(#enhe-satin)" />
      </g>
    </svg>
  );
}

export function HomeMembershipOffer({ locale }: { locale: Locale }) {
  const en = locale === "en";
  const dialog = useRef<HTMLDialogElement>(null);

  function open() {
    const node = dialog.current;
    if (!node || node.open) return;
    if (typeof node.showModal === "function") node.showModal();
    else node.setAttribute("open", "");
    node.querySelector("h2")?.focus({ preventScroll: true });
  }

  function dismiss() {
    try {
      window.sessionStorage.setItem(dismissedKey, "1");
    } catch {
      // Closing and reopening still work with browser storage disabled.
    }
    const node = dialog.current;
    if (node?.close) node.close();
    else node?.removeAttribute("open");
  }

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(dismissedKey) === "1") return;
    } catch {
      // Treat blocked storage as a fresh visit.
    }
    open();
  }, []);

  return (
    <div className={styles.anchor} data-no-card-glow>
      <button type="button" aria-haspopup="dialog" aria-label={en ? "View offer" : "查看限时特惠"}
        className={styles.pendant} onClick={open}>
        <span className={styles.swing} aria-hidden="true"><span>COUPON</span></span>
      </button>
      <dialog ref={dialog} className={styles.offer} aria-labelledby="membership-offer-title" aria-modal="true"
        onCancel={event => { event.preventDefault(); dismiss(); }}
        onClick={event => { if (event.target === event.currentTarget) dismiss(); }}>
        <div className={styles.scene}>
          <Gift />
          <button type="button" className={styles.close} aria-label={en ? "Close offer" : "关闭特惠"} onClick={dismiss}>
            <X size={20} strokeWidth={2} aria-hidden />
          </button>
          <div className={styles.envelope}>
            <div className={styles.inset}>
              <div className={styles.ticket}>
                <div className={styles.copy}>
                  <h2 id="membership-offer-title" tabIndex={-1}>{en ? "Limited offer!" : "限时特惠！"}</h2>
                  <p className={styles.benefit}>
                    <strong><small>¥</small>{membershipOffer.amount}</strong>
                    <span>
                      {en ? "for" : "即可获得"}
                      <b>{en ? "Lifetime Ultimate" : "永久至尊会员"}</b>
                      <small>{en ? "Unlimited downloads of member‑only resources" : "会员专享资源无限下载"}</small>
                    </span>
                  </p>
                  <p className={styles.dates}>{membershipOffer.dates}</p>
                </div>
                <div className={styles.stub}><MembershipCrown tier="ultimate" label="" size={100} highResolution /></div>
              </div>
            </div>
            <div className={styles.front}>
              <p>{en ? "Offer ends soon" : "特惠即将过期"}</p>
              <a href={en ? "/en/membership" : "/membership"} onClick={dismiss}>{en ? "Subscribe" : "点击订阅"}</a>
            </div>
          </div>
        </div>
      </dialog>
    </div>
  );
}
