"use client";

import type { ReactNode } from "react";
import styles from "./showcase.module.css";

const desktopHover =
  "(min-width: 900px) and (hover: hover) and (pointer: fine)";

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
  return (
    <details
      className={styles.experience}
      name="featured-experiences"
      open={initiallyOpen}
      data-experience={id}
      onPointerEnter={(event) => {
        if (
          event.pointerType !== "mouse" ||
          !matchMedia(desktopHover).matches
        ) {
          return;
        }

        const panel = event.currentTarget;
        const focusedPanel = document.activeElement
          ?.closest(":focus-visible")
          ?.closest("details[open][data-experience]");

        // Keep the current links visible while a visitor is using the keyboard.
        if (panel.open || (focusedPanel && focusedPanel !== panel)) return;
        panel.open = true;
      }}
    >
      <summary
        className={styles.experienceTrigger}
        onClick={(event) => {
          if (event.detail === 0 || !matchMedia(desktopHover).matches) return;
          if (
            event.nativeEvent instanceof PointerEvent &&
            (event.nativeEvent.pointerType === "touch" ||
              event.nativeEvent.pointerType === "pen")
          ) {
            return;
          }

          // Desktop mouse clicks select panels even when the hover already opened them.
          event.preventDefault();
          const panel = event.currentTarget.parentElement;
          if (panel instanceof HTMLDetailsElement) panel.open = true;
        }}
      >
        {label}
      </summary>
      {children}
    </details>
  );
}
