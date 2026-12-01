"use client";

import { useEffect, useRef } from "react";
import { EmojiText } from "@/components/emoji-text";
import { MembershipCrown } from "@/components/membership/membership-marks";
import type { MembershipTier } from "@/lib/membership-plans";

import "./membership-profile-card.css";

const TILT_STRENGTH = 12;
const PARALLAX = 8;

export function MembershipProfileCard({ tier, name, title, handle, status }: {
  tier: MembershipTier;
  name: string;
  title: string;
  handle: string;
  status: string;
}) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const size = { width: root.offsetWidth, height: root.offsetHeight };
    const x = { p: 0, v: 0, target: 0 };
    const y = { p: 0, v: 0, target: 0 };
    const axes = [x, y];
    const light = { p: 0, target: 0 };
    let raf = 0;
    let last = 0;
    let slowUntil = 0;
    let touchId: number | null = null;

    const write = () => {
      const tilt = Math.min(1, Math.hypot(x.p, y.p));
      const style = root.style;
      style.setProperty("--pc-light-x", `${((x.p + 1) * 0.5 * size.width).toFixed(1)}px`);
      style.setProperty("--pc-light-y", `${((y.p + 1) * 0.5 * size.height).toFixed(1)}px`);
      style.setProperty("--pc-pointer-x", `${((x.p + 1) * 50).toFixed(2)}%`);
      style.setProperty("--pc-pointer-y", `${((y.p + 1) * 50).toFixed(2)}%`);
      style.setProperty("--pc-band-x", `${(50 + x.p * 15).toFixed(2)}%`);
      style.setProperty("--pc-band-y", `${(50 + y.p * 15).toFixed(2)}%`);
      style.setProperty("--pc-rotate-x", `${(y.p * TILT_STRENGTH).toFixed(3)}deg`);
      style.setProperty("--pc-rotate-y", `${(-x.p * TILT_STRENGTH).toFixed(3)}deg`);
      style.setProperty("--pc-shift-x", `${(x.p * PARALLAX).toFixed(2)}px`);
      style.setProperty("--pc-shift-y", `${(y.p * PARALLAX).toFixed(2)}px`);
      style.setProperty("--pc-reach", tilt.toFixed(4));
      style.setProperty("--pc-tilt", (tilt * light.p).toFixed(4));
      style.setProperty("--pc-active", light.p.toFixed(4));
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000 || 0);
      last = now;
      const slow = now < slowUntil;
      const stiffness = slow ? 24 : 120;
      const damping = slow ? 9 : 16;
      const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
      const h = dt / steps;
      for (let step = 0; step < steps; step++) {
        for (const axis of axes) {
          axis.v += (stiffness * (axis.target - axis.p) - damping * axis.v) * h;
          axis.p += axis.v * h;
        }
      }
      const tau = light.target > light.p ? 0.18 : slow ? 0.9 : 0.45;
      light.p += (light.target - light.p) * (1 - Math.exp(-dt / tau));
      const moving =
        Math.abs(x.target - x.p) > 0.0005 ||
        Math.abs(y.target - y.p) > 0.0005 ||
        Math.abs(x.v) > 0.0005 ||
        Math.abs(y.v) > 0.0005 ||
        Math.abs(light.target - light.p) > 0.002;
      if (moving) {
        raf = requestAnimationFrame(frame);
      } else {
        x.p = x.target;
        y.p = y.target;
        light.p = light.target;
        raf = 0;
      }
      write();
    };

    const wake = () => {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    const aim = (nx: number, ny: number, on: boolean) => {
      x.target = Math.min(1, Math.max(-1, nx));
      y.target = Math.min(1, Math.max(-1, ny));
      light.target = on ? 1 : 0;
      slowUntil = 0;
      wake();
    };

    const aimAt = (event: PointerEvent) => {
      const rect = root.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      aim(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        ((event.clientY - rect.top) / rect.height) * 2 - 1,
        true
      );
    };

    const onEnter = (event: PointerEvent) => {
      if (event.pointerType === "mouse") aimAt(event);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "mouse" || event.pointerId === touchId) aimAt(event);
    };
    const onLeave = (event: PointerEvent) => {
      if (event.pointerType === "mouse") aim(0, 0, false);
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse") return;
      touchId = event.pointerId;
      aimAt(event);
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== touchId) return;
      touchId = null;
      aim(0, 0, false);
    };

    root.addEventListener("pointerenter", onEnter);
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerleave", onLeave);
    root.addEventListener("pointerdown", onDown);
    root.addEventListener("pointerup", onUp);
    root.addEventListener("pointercancel", onUp);

    const observer = new ResizeObserver(() => {
      size.width = root.offsetWidth;
      size.height = root.offsetHeight;
      write();
    });
    observer.observe(root);

    x.p = 0.62;
    y.p = -0.55;
    light.p = 1;
    slowUntil = performance.now() + 1400;
    write();
    wake();

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      root.removeEventListener("pointerenter", onEnter);
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", onLeave);
      root.removeEventListener("pointerdown", onDown);
      root.removeEventListener("pointerup", onUp);
      root.removeEventListener("pointercancel", onUp);
    };
  }, []);

  return (
    <div ref={rootRef} className="enhe-member-profile" data-no-card-glow>
      <div className="enhe-member-profile__body">
        <div className="enhe-member-profile__tile">
          <span className="enhe-member-profile__sheen" aria-hidden="true" />
          <span className="enhe-member-profile__holo" aria-hidden="true">
            <span className="enhe-member-profile__holo-glow" />
            <span className="enhe-member-profile__holo-shift" />
          </span>
          <MembershipCrown tier={tier} label="" size={320} highResolution className="enhe-member-profile__photo" />
          <span className="enhe-member-profile__scrim" aria-hidden="true" />
          <div className="enhe-member-profile__info">
            <h2 className="enhe-member-profile__name" title={name}><EmojiText text={name} /></h2>
            <p className="enhe-member-profile__title">{title}</p>
          </div>
          <span className="enhe-member-profile__tile-rim" aria-hidden="true" />
        </div>
        <div className="enhe-member-profile__footer">
          <span className="enhe-member-profile__handle">@{handle}</span>
          <span className="enhe-member-profile__status">{status}</span>
        </div>
        <span className="enhe-member-profile__glare" aria-hidden="true" />
        <span className="enhe-member-profile__shade" aria-hidden="true" />
        <span className="enhe-member-profile__rim" aria-hidden="true" />
      </div>
    </div>
  );
}
