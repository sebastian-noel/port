"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./experiences.module.css";

export function ExperienceTimeline({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = root.current;
    if (!container) return;
    const cards = Array.from(
      container.querySelectorAll<HTMLElement>("article"),
    );
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const animations = new Set<Animation>();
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
              { opacity: 0.55, transform: "translateX(28px)" },
              { opacity: 1, transform: "translateX(0)" },
            ],
            { duration: 750, easing: "cubic-bezier(.22,1,.36,1)" },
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
    container.addEventListener("focusin", finishAnimations);
    preference.addEventListener("change", finishAnimations);

    return () => {
      reveal.disconnect();
      cards.forEach((card) => card.removeAttribute("data-observed"));
      finishAnimations();
      container.removeEventListener("focusin", finishAnimations);
      preference.removeEventListener("change", finishAnimations);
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
