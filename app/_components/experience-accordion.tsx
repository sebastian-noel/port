"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./showcase.module.css";

const desktopLayout = "(min-width: 900px)";
const desktopHover = `${desktopLayout} and (hover: hover) and (pointer: fine)`;
const hoverDelay = 90;
const resizeMotion = {
  duration: 260,
  easing: "cubic-bezier(0.22, 0.75, 0.27, 1)",
};
const resizeAnimations = new WeakMap<HTMLDetailsElement, Animation[]>();

function measurePanel(panel: HTMLDetailsElement) {
  const bounds = panel.getBoundingClientRect();
  const role = panel.querySelector(`.${styles.experienceRole}`);
  return {
    bounds,
    captionY: (role?.getBoundingClientRect().top ?? bounds.top) - bounds.top,
  };
}

function setPanelOpen(panel: HTMLDetailsElement, open: boolean) {
  if (panel.open === open) return;
  if (
    !matchMedia(`${desktopLayout} and (prefers-reduced-motion: no-preference)`)
      .matches ||
    typeof panel.animate !== "function"
  ) {
    panel.open = open;
    return;
  }

  const panels = Array.from(
    panel.parentElement?.querySelectorAll<HTMLDetailsElement>(
      ":scope > details[data-experience]",
    ) ?? [panel],
  );

  // Measure the displayed positions so a new selection can interrupt a resize.
  const before = panels.map(measurePanel);
  panels.forEach((item) => {
    resizeAnimations.get(item)?.forEach((animation) => animation.cancel());
  });
  panel.open = open;
  const after = panels.map(measurePanel);

  // Lay out the new widths once, then animate from the old positions with transforms.
  panels.forEach((item, index) => {
    const from = before[index];
    const to = after[index];
    if (!to.bounds.width) return;
    const scale = from.bounds.width / to.bounds.width;
    const shift = from.bounds.left - to.bounds.left;
    const captionShift = from.captionY - to.captionY;
    if (Math.abs(1 - scale) < 0.001 && Math.abs(shift) < 0.5) return;

    const animations = [
      item.animate(
        [
          { translate: `${shift}px`, scale: `${scale} 1` },
          { translate: "0px", scale: "1 1" },
        ],
        resizeMotion,
      ),
    ];

    // Counter-scale only the text and links that are visible.
    const captions = `summary > h3, .${styles.experienceRole}`;
    const controls = item.querySelectorAll(
      item.open ? `${captions}, .${styles.experienceBody}` : captions,
    );
    for (const control of controls) {
      const summaryText = control.matches(`h3, .${styles.experienceRole}`);
      animations.push(
        control.animate(
          [0, 0.25, 0.5, 0.75, 1].map((progress) => {
            const counterScale = 1 / (scale + (1 - scale) * progress);
            const y = summaryText ? captionShift * (1 - progress) : 0;
            return {
              offset: progress,
              transform: `translateY(${y}px) scaleX(${counterScale})`,
            };
          }),
          resizeMotion,
        ),
      );
    }
    resizeAnimations.set(item, animations);
  });
}

export function ExperiencePanel({
  id,
  initiallyOpen,
  label,
  children,
}: {
  id: string;
  initiallyOpen: boolean;
  label: ReactNode;
  children: ReactNode;
}) {
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  function cancelHover() {
    clearTimeout(hoverTimer.current);
    hoverTimer.current = undefined;
  }
  useEffect(() => cancelHover, []);

  return (
    <details
      className={styles.experience}
      name="featured-experiences"
      open={initiallyOpen}
      data-experience={id}
      onPointerLeave={cancelHover}
      onPointerMove={(event) => {
        const panel = event.currentTarget;
        // Scrolling under a resting pointer can fire enter events.
        if (
          hoverTimer.current !== undefined ||
          panel.open ||
          event.pointerType !== "mouse" ||
          event.buttons !== 0 ||
          !matchMedia(desktopHover).matches
        ) {
          return;
        }

        // A trackpad can move the pointer while the page is still coasting.
        const scrollAtEntry = window.scrollY;
        hoverTimer.current = setTimeout(() => {
          hoverTimer.current = undefined;
          if (window.scrollY !== scrollAtEntry || !panel.matches(":hover"))
            return;
          const focusedPanel = document.activeElement
            ?.closest(":focus-visible")
            ?.closest("details[open][data-experience]");
          if (focusedPanel && focusedPanel !== panel) return;
          setPanelOpen(panel, true);
        }, hoverDelay);
      }}
    >
      <summary
        className={styles.experienceTrigger}
        onClick={(event) => {
          cancelHover();
          if (!matchMedia(desktopLayout).matches) return;
          const panel = event.currentTarget.parentElement;
          if (!(panel instanceof HTMLDetailsElement)) return;

          const pointer =
            event.nativeEvent instanceof PointerEvent
              ? event.nativeEvent.pointerType
              : "mouse";
          const selectsPanel =
            event.detail > 0 &&
            pointer !== "touch" &&
            pointer !== "pen" &&
            matchMedia(desktopHover).matches;

          event.preventDefault();
          setPanelOpen(panel, selectsPanel || !panel.open);
        }}
      >
        {label}
      </summary>
      {children}
    </details>
  );
}
