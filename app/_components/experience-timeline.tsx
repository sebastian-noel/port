"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./experiences.module.css";

export function ExperienceTimeline({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [allOpen, setAllOpen] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const container = root.current;
    if (!container) return;
    const cards = Array.from(
      container.querySelectorAll<HTMLElement>("article"),
    );
    const details = Array.from(
      container.querySelectorAll<HTMLDetailsElement>("details"),
    );
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const animations = new Set<Animation>();
    function syncDetails() {
      setAllOpen(details.length > 0 && details.every((detail) => detail.open));
    }
    function finishAnimations() {
      animations.forEach((animation) => animation.finish());
      animations.clear();
    }
    const reveal = new IntersectionObserver(
      (entries) => {
        entries.forEach(({ target, isIntersecting }) => {
          if (!isIntersecting) return;
          reveal.unobserve(target);
          target.setAttribute("data-revealed", "");
          if (preference.matches || target.contains(document.activeElement))
            return;
          const card = target.querySelector("[data-experience-card]");
          if (!card) return;
          const animation = card.animate(
            [
              { opacity: 0.55, transform: "translateY(16px)" },
              { opacity: 1, transform: "translateY(0)" },
            ],
            { duration: 390, easing: "cubic-bezier(.22,1,.36,1)" },
          );
          animations.add(animation);
          animation.onfinish = () => animations.delete(animation);
        });
      },
      { threshold: 0.08 },
    );
    cards.forEach((card) => {
      card.setAttribute("data-observed", "");
      reveal.observe(card);
    });
    details.forEach((detail) => detail.addEventListener("toggle", syncDetails));
    container.addEventListener("focusin", finishAnimations);
    preference.addEventListener("change", finishAnimations);
    setReady(true);

    return () => {
      reveal.disconnect();
      cards.forEach((card) => card.removeAttribute("data-observed"));
      finishAnimations();
      details.forEach((detail) =>
        detail.removeEventListener("toggle", syncDetails),
      );
      container.removeEventListener("focusin", finishAnimations);
      preference.removeEventListener("change", finishAnimations);
    };
  }, []);

  return (
    <div className={styles.experiences} ref={root}>
      <div className={styles.toolbar}>
        <button
          className={styles.expandAll}
          type="button"
          hidden={!ready}
          aria-expanded={allOpen}
          aria-controls="experience-cards"
          onClick={() => {
            root.current?.querySelectorAll("details").forEach((detail) => {
              detail.open = !allOpen;
            });
            setAllOpen(!allOpen);
          }}
        >
          <span aria-hidden="true">{allOpen ? "−" : "+"}</span>
          {allOpen ? "Hide all details" : "Show all details"}
        </button>
      </div>
      <div className={styles.cards} id="experience-cards">
        {children}
      </div>
    </div>
  );
}
