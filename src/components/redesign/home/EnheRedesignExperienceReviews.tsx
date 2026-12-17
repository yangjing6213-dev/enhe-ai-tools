"use client";

import { UserAvatar } from "@/components/user-avatar";
import { EmojiText } from "@/components/emoji-text";
import { Pause, Play, UserRound } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { RedesignLocale } from "@/components/redesign/types";
import type { HomepageCommentCard } from "@/lib/redesign/home/homepage-comment-display";
import {
  HOME_REVIEWS,
  REVIEW_AUTO_INTERVAL_MS,
  REVIEW_INITIAL_INDEX,
  REVIEW_MANUAL_RESUME_MS,
} from "@/lib/redesign/home/home-reviews";
import { HOME_COPY } from "@/lib/redesign/home/home-copy";
import { REVIEW_DRAG_THRESHOLD_PX } from "./early-showcase";

const REVIEW_COPY = {
  zh: {
    pause: "暂停轮播",
    resume: "继续轮播",
    reducedMotion: "已按系统设置暂停轮播",
    stars: (count: number) => `${count} 星`,
  },
  en: {
    pause: "Pause carousel",
    resume: "Resume carousel",
    reducedMotion: "Paused by your motion settings",
    stars: (count: number) => `${count} stars`,
  },
} satisfies Record<
  RedesignLocale,
  {
    pause: string;
    resume: string;
    reducedMotion: string;
    stars: (count: number) => string;
  }
>;

type ReviewTimerActions = {
  scheduleManualResume: () => void;
  pauseManually: () => void;
  resumeManually: () => void;
};

type EarlyReviewInput = {
  paused: boolean;
  steps: number;
  mode: "keyboard" | "pointer" | null;
  pointer: { id: number; x: number } | null;
};

function getReviewOffset(index: number, activeIndex: number, count: number) {
  const half = Math.floor(count / 2);
  const rawOffset = index - activeIndex;

  if (rawOffset > half) return rawOffset - count;
  if (rawOffset < -half) return rawOffset + count;
  return rawOffset;
}

export function EnheRedesignExperienceReviews({
  locale,
  featuredComments = []
}: {
  locale: RedesignLocale;
  featuredComments?: readonly HomepageCommentCard[];
}) {
  const copy = { ...HOME_COPY[locale].review, ...REVIEW_COPY[locale] };
  const featuredReviewCards = featuredComments;
  const reviews: readonly HomepageCommentCard[] = featuredReviewCards.length
    ? featuredReviewCards
    : HOME_REVIEWS.map((review) => ({
        id: review.productId,
        displayName: review.displayName[locale],
        productLabel: review.productLabel[locale],
        quote: review.quote[locale],
        avatarSrc: review.avatarSrc,
        avatarAlt: review.avatarAlt[locale],
        stars: review.stars
      }));
  const reviewCount = reviews.length;
  const disclosure = featuredReviewCards.length
    ? locale === "zh"
      ? "精选社区评价"
      : "Selected community reviews"
    : copy.disclosure;
  const reviewSectionRef = useRef<HTMLElement | null>(null);
  const timerActionsRef = useRef<ReviewTimerActions | null>(null);
  const focusPausedRef = useRef(false);
  const manuallyPausedRef = useRef(false);
  const pointerRef = useRef<EarlyReviewInput["pointer"]>(null);
  const resumeAtRef = useRef(0);
  const [index, setIndex] = useState(REVIEW_INITIAL_INDEX);
  const [motionModality, setMotionModality] = useState<"automatic" | "pointer" | "keyboard">("automatic");
  const [isAutoRotating, setIsAutoRotating] = useState(true);
  const [isManuallyPaused, setIsManuallyPaused] = useState(false);
  const [isReducedMotion, setIsReducedMotion] = useState(false);

  const move = (delta: -1 | 1, modality: "pointer" | "keyboard") => {
    setMotionModality(modality);
    setIndex((current) => (current + delta + reviewCount) % reviewCount);
    timerActionsRef.current?.scheduleManualResume();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      move(-1, "keyboard");
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      move(1, "keyboard");
    }
  };

  useEffect(() => {
    const section = reviewSectionRef.current;
    if (!section) return;

    let intervalId: number | null = null;
    let resumeTimeoutId: number | null = null;
    let isMounted = true;
    focusPausedRef.current = section.contains(document.activeElement);
    let reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const setAutoRotationState = (nextValue: boolean) => {
      if (isMounted) setIsAutoRotating(nextValue);
    };

    const clearAutoInterval = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
      setAutoRotationState(false);
    };

    const clearResumeTimeout = (discardDeadline = true) => {
      if (discardDeadline) resumeAtRef.current = 0;
      if (resumeTimeoutId !== null) {
        window.clearTimeout(resumeTimeoutId);
        resumeTimeoutId = null;
      }
    };

    const canRunAutomatically = () =>
      !reducedMotion &&
      !document.hidden &&
      !focusPausedRef.current &&
      !manuallyPausedRef.current &&
      !pointerRef.current &&
      resumeTimeoutId === null;

    const startAutoInterval = () => {
      if (!canRunAutomatically()) {
        setAutoRotationState(false);
        return;
      }
      if (intervalId !== null) {
        setAutoRotationState(true);
        return;
      }
      intervalId = window.setInterval(() => {
        setMotionModality("automatic");
        setIndex((current) => (current + 1) % reviewCount);
      }, REVIEW_AUTO_INTERVAL_MS);
      setAutoRotationState(true);
    };

    const pause = () => {
      clearAutoInterval();
    };

    const resume = () => {
      startAutoInterval();
    };

    const scheduleManualResume = (delay = REVIEW_MANUAL_RESUME_MS) => {
      clearAutoInterval();
      clearResumeTimeout();
      if (
        reducedMotion ||
        document.hidden ||
        focusPausedRef.current ||
        manuallyPausedRef.current
      ) {
        return;
      }
      resumeAtRef.current = Date.now() + delay;
      resumeTimeoutId = window.setTimeout(() => {
        resumeTimeoutId = null;
        resumeAtRef.current = 0;
        startAutoInterval();
      }, delay);
    };

    const handleFocusIn = () => {
      focusPausedRef.current = true;
      clearResumeTimeout();
      pause();
    };
    const handleFocusOut = (event: FocusEvent) => {
      const nextTarget = event.relatedTarget;
      if (!(nextTarget instanceof Node) || !section.contains(nextTarget)) {
        focusPausedRef.current = false;
        resume();
      }
    };
    const handlePointerDown = (event: PointerEvent) => {
      if (pointerRef.current) return;
      pointerRef.current = { id: event.pointerId, x: event.clientX };
      pause();
    };
    const handlePointerUp = (event: PointerEvent) => {
      const pointer = pointerRef.current;
      if (!pointer || event.pointerId !== pointer.id) return;
      pointerRef.current = null;
      const deltaX = event.clientX - pointer.x;
      if (Math.abs(deltaX) > REVIEW_DRAG_THRESHOLD_PX) {
        const direction: -1 | 1 = deltaX > 0 ? -1 : 1;
        setMotionModality("pointer");
        setIndex((current) => (current + direction + reviewCount) % reviewCount);
        scheduleManualResume();
      }

      resume();
    };
    const handlePointerCancel = (event: Event) => {
      if (!pointerRef.current || ("pointerId" in event && event.pointerId !== pointerRef.current.id)) return;
      pointerRef.current = null;
      resume();
    };
    const handleVisibilityChange = (event: Event) => {
      if (document.hidden) {
        handlePointerCancel(event);
        pause();
        clearResumeTimeout();
      } else {
        resume();
      }
    };
    const handleReducedMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      if (isMounted) setIsReducedMotion(reducedMotion);
      if (reducedMotion) {
        pause();
        clearResumeTimeout();
      } else {
        resume();
      }
    };
    const pauseManually = () => {
      manuallyPausedRef.current = true;
      if (isMounted) setIsManuallyPaused(true);
      clearResumeTimeout();
      pause();
    };
    const resumeManually = () => {
      manuallyPausedRef.current = false;
      if (isMounted) setIsManuallyPaused(false);
      clearResumeTimeout();
      startAutoInterval();
    };

    timerActionsRef.current = {
      scheduleManualResume,
      pauseManually,
      resumeManually,
    };
    setIsReducedMotion(reducedMotion);
    section.addEventListener("focusin", handleFocusIn);
    section.addEventListener("focusout", handleFocusOut);
    section.addEventListener("pointerdown", handlePointerDown);
    // A mouse drag may finish outside the section. Only end our own gesture.
    document.addEventListener("pointerup", handlePointerUp, true);
    document.addEventListener("pointercancel", handlePointerCancel, true);
    window.addEventListener("blur", handlePointerCancel);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    mediaQuery.addEventListener("change", handleReducedMotionChange);
    // An effect restart must preserve the remaining manual pause, not restart it.
    const remaining = resumeAtRef.current - Date.now();
    if (remaining > 0) scheduleManualResume(remaining);
    // Take over from the inline handler only once the controls and timers exist.
    document.dispatchEvent(new CustomEvent("enhe:reviews-ready", {
      detail: ({ paused, steps, mode, pointer }: EarlyReviewInput) => {
        if (paused && !reducedMotion) pauseManually();
        pointerRef.current = pointer;
        if (mode) {
          setMotionModality(mode);
          setIndex(current => (current + (steps % reviewCount) + reviewCount) % reviewCount);
          scheduleManualResume();
        }
      },
    }));
    startAutoInterval();

    return () => {
      isMounted = false;
      clearAutoInterval();
      clearResumeTimeout(false);
      timerActionsRef.current = null;
      section.removeEventListener("focusin", handleFocusIn);
      section.removeEventListener("focusout", handleFocusOut);
      section.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("pointerup", handlePointerUp, true);
      document.removeEventListener("pointercancel", handlePointerCancel, true);
      window.removeEventListener("blur", handlePointerCancel);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      mediaQuery.removeEventListener("change", handleReducedMotionChange);
    };
  }, [reviewCount]);

  return (
    <section
      ref={reviewSectionRef}
      className="redesign-home-reviews"
      data-motion-modality={motionModality}
      role="region"
      aria-labelledby="redesign-home-reviews-heading"
      aria-keyshortcuts="ArrowLeft ArrowRight"
      tabIndex={0}
      onKeyDown={handleKeyDown}
    >
      <div className="redesign-home-reviews-inner">
        <div className="redesign-home-reviews-heading-row">
          <span className="home-mini-orbit" aria-hidden="true"><span /></span>
          <h2 id="redesign-home-reviews-heading" className="redesign-bold-copy">{copy.heading}</h2>
          <button
            type="button"
            className="redesign-home-reviews-rotation"
            disabled={isReducedMotion}
            aria-label={
              isReducedMotion
                ? copy.reducedMotion
                : isManuallyPaused
                  ? copy.resume
                  : copy.pause
            }
            aria-pressed={isManuallyPaused}
            onClick={() => {
              if (isManuallyPaused) {
                timerActionsRef.current?.resumeManually();
              } else {
                timerActionsRef.current?.pauseManually();
              }
            }}
          >
            {isManuallyPaused ? (
              <Play aria-hidden="true" size={18} />
            ) : (
              <Pause aria-hidden="true" size={18} />
            )}
          </button>
        </div>
        <p className="redesign-home-reviews-disclosure">{disclosure}</p>
        <div className="redesign-home-reviews-window">
          <div
            className="redesign-home-reviews-track"
            aria-live={isAutoRotating ? "off" : "polite"}
          >
            {reviews.map((review, reviewIndex) => {
              const offset = getReviewOffset(reviewIndex, index % reviewCount, reviewCount);
              const isActive = offset === 0;

              return (
                <article
                  key={review.id}
                  className="redesign-home-review-card"
                  data-active={isActive}
                  data-position={offset}
                  aria-hidden={!isActive}
                  aria-label={`${review.productLabel} — ${copy.heading}`}
                >
                  <div className="redesign-home-review-top">
                    {review.avatarSrc && review.avatarAlt ? (
                      <UserAvatar
                        className="redesign-home-review-avatar"
                        src={review.avatarSrc}
                        alt={review.avatarAlt}
                        fallbackSeed={review.displayName}
                        unoptimized={false}
                        size={56}
                      />
                    ) : (
                      <span className="redesign-home-review-avatar-placeholder" aria-hidden="true">
                        <UserRound size={24} />
                      </span>
                    )}
                    <div className="redesign-home-review-person">
                      <strong><EmojiText text={review.displayName} /></strong>
                      <span>{review.productLabel}</span>
                      {review.sourceLabel ? <span>{review.sourceLabel}</span> : null}
                    </div>
                    {review.stars ? (
                      <span className="redesign-home-review-stars" aria-label={copy.stars(review.stars)}>
                        {"★".repeat(review.stars)}{"☆".repeat(5 - review.stars)}
                      </span>
                    ) : null}
                  </div>
                  <blockquote><EmojiText text={review.quote} /></blockquote>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
