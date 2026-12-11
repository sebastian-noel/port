"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./showcase.module.css";

export function ShowcaseMotion({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    if (!("IntersectionObserver" in window)) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const wide = matchMedia("(min-width: 1200px)");
    const connection = (
      navigator as Navigator & {
        connection?: { saveData?: boolean };
      }
    ).connection;
    const animations = new Set<Animation>();
    const videos = [...element.querySelectorAll<HTMLVideoElement>("video")];
    const visibleVideos = new Set<HTMLVideoElement>();
    const revealTargets = [
      ...element.querySelectorAll<HTMLElement>("[data-project]"),
    ];

    const pending = revealTargets.filter(
      (target) =>
        !reduced.matches && target.getBoundingClientRect().top >= innerHeight,
    );
    pending.forEach((target) => {
      target.dataset.pending = "true";
    });

    function syncMotion() {
      if (!element) return;
      const stopped = reduced.matches || document.hidden;
      element.dataset.motion = stopped ? "paused" : "playing";
      if (reduced.matches) {
        revealTargets.forEach((target) => {
          delete target.dataset.pending;
        });
      }
      for (const animation of animations) {
        if (reduced.matches) animation.finish();
        else if (document.hidden) animation.pause();
        else animation.play();
      }
      for (const video of videos) {
        if (stopped || connection?.saveData || !visibleVideos.has(video)) {
          video.pause();
          continue;
        }
        // Attach sources only when a visible clip is allowed to play.
        if (!video.getAttribute("src") && video.dataset.src) {
          video.src = video.dataset.src;
        }
        void video.play().then(
          () => {
            delete video.dataset.unavailable;
          },
          () => {
            video.dataset.unavailable = "true";
          },
        );
      }
    }

    function reveal(
      target: HTMLElement,
      delay: number,
      desktop: boolean,
      animate: boolean,
    ) {
      reveals.unobserve(target);
      const content = target.querySelector<HTMLElement>(
        "[data-project-reveal]",
      );
      if (!target.dataset.pending || !content) return;
      delete target.dataset.pending;
      if (reduced.matches || !animate) return;

      // On desktop the shared grid row ends exactly one section gutter above the clip edge.
      const distance = desktop ? "calc(100% + var(--work-bottom))" : "32px";
      const animation = content.animate(
        [
          { transform: `translateY(${distance})` },
          { transform: "translateY(0)" },
        ],
        {
          duration: desktop ? 500 : 450,
          delay,
          easing: "cubic-bezier(.16,1,.3,1)",
          fill: "backwards",
        },
      );
      animations.add(animation);
      const forget = () => animations.delete(animation);
      void animation.finished.then(forget, forget);
    }

    const reveals = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting);
      if (!visible.length) return;
      if (wide.matches) {
        // Fast scrolling or a restored position should show cards already near the top immediately.
        const animate = visible.every(
          (entry) => entry.boundingClientRect.top >= 80,
        );
        ["recall", "greghouse", "permanence"].forEach((slug, index) => {
          const target = revealTargets.find(
            (card) => card.dataset.project === slug,
          );
          if (target) reveal(target, index * 400, true, animate);
        });
        reveals.disconnect();
      } else {
        for (const entry of visible) {
          reveal(
            entry.target as HTMLElement,
            0,
            false,
            entry.boundingClientRect.top >= 80,
          );
        }
      }
    });
    pending.forEach((target) => reveals.observe(target));

    const playback = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const media = entry.target as HTMLElement;
          const video = media.querySelector("video");
          if (!video) continue;
          if (entry.isIntersecting) visibleVideos.add(video);
          else visibleVideos.delete(video);
        }
        syncMotion();
      },
      { threshold: 0.15 },
    );
    for (const video of videos) {
      const media = video.closest("[data-showcase-media]");
      if (media) playback.observe(media);
    }

    function revealFocus(event: FocusEvent) {
      const target = (event.target as HTMLElement).closest<HTMLElement>(
        "[data-project]",
      );
      if (!target) return;
      reveals.unobserve(target);
      delete target.dataset.pending;
      for (const animation of animations) {
        const effect = animation.effect;
        if (
          effect instanceof KeyframeEffect &&
          effect.target &&
          target.contains(effect.target)
        ) {
          animation.finish();
        }
      }
    }

    syncMotion();
    reduced.addEventListener("change", syncMotion);
    document.addEventListener("visibilitychange", syncMotion);
    element.addEventListener("focusin", revealFocus);
    return () => {
      reveals.disconnect();
      playback.disconnect();
      reduced.removeEventListener("change", syncMotion);
      document.removeEventListener("visibilitychange", syncMotion);
      element.removeEventListener("focusin", revealFocus);
      animations.forEach((animation) => animation.cancel());
      videos.forEach((video) => video.pause());
      revealTargets.forEach((target) => {
        delete target.dataset.pending;
      });
    };
  }, []);

  return (
    <div className={styles.showcase} ref={root}>
      {children}
    </div>
  );
}
