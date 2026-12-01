"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./experiences.module.css";

export function ExperienceTimeline({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = root.current;
    if (!container) return;
    const entries = Array.from(
      container.querySelectorAll<HTMLElement>(".timeline-entry"),
    );
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    if (preference.matches) return;

    let nextIndex = 0;
    let requestedIndex = -1;
    let revealing = false;

    function finishThrough(index: number) {
      if (index < nextIndex) return;
      for (; nextIndex <= index; nextIndex++) {
        const entry = entries[nextIndex];
        observer.unobserve(entry);
        entry.removeAttribute("data-reveal");
      }
      revealing = false;
    }

    function revealNext() {
      if (revealing) return;
      // Settle entries skipped by a fast scroll before animating the visible one.
      while (
        nextIndex <= requestedIndex &&
        entries[nextIndex].getBoundingClientRect().bottom <= 0
      ) {
        finishThrough(nextIndex);
      }
      if (nextIndex > requestedIndex) return;
      revealing = true;
      entries[nextIndex].setAttribute("data-reveal", "running");
    }

    const observer = new IntersectionObserver(
      (updates) => {
        for (const { target, isIntersecting } of updates) {
          if (!isIntersecting) continue;
          const index = entries.findIndex((entry) => entry === target);
          requestedIndex = Math.max(requestedIndex, index);
          observer.unobserve(target);
        }
        revealNext();
      },
      { threshold: 0.08 },
    );

    function handleAnimationEnd(event: AnimationEvent) {
      const card = entries[nextIndex]?.querySelector("[data-experience-card]");
      if (!revealing || event.target !== card) return;
      finishThrough(nextIndex);
      revealNext();
    }

    function revealTarget(target: Element | null) {
      const index = entries.findIndex((entry) => entry.contains(target));
      finishThrough(index);
      revealNext();
    }

    function handleFocus(event: FocusEvent) {
      if (event.target instanceof Element) revealTarget(event.target);
    }

    function handleHashChange() {
      revealTarget(document.querySelector(":target"));
    }

    function handleMotionChange() {
      if (preference.matches) finishThrough(entries.length - 1);
    }

    entries.forEach((entry) => {
      entry.setAttribute("data-reveal", "pending");
      observer.observe(entry);
    });
    container.addEventListener("animationend", handleAnimationEnd);
    container.addEventListener("focusin", handleFocus);
    window.addEventListener("hashchange", handleHashChange);
    preference.addEventListener("change", handleMotionChange);
    handleHashChange();
    revealTarget(document.activeElement);

    return () => {
      observer.disconnect();
      entries.forEach((entry) => entry.removeAttribute("data-reveal"));
      container.removeEventListener("animationend", handleAnimationEnd);
      container.removeEventListener("focusin", handleFocus);
      window.removeEventListener("hashchange", handleHashChange);
      preference.removeEventListener("change", handleMotionChange);
    };
  }, []);

  return (
    <div className={styles.experiences} ref={root}>
      <div className={styles.cards} id="experience-cards">
        {children}
      </div>
    </div>
  );
}
