"use client";

import type { ReactNode } from "react";
import styles from "./showcase.module.css";

export function ExperiencePanel({
  id,
  initiallyOpen,
  children,
}: {
  id: string;
  initiallyOpen: boolean;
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
          !matchMedia(
            "(min-width: 900px) and (hover: hover) and (pointer: fine)",
          ).matches
        ) {
          return;
        }

        const panel = event.currentTarget;
        const focusedPanel = document.activeElement
          ?.closest(":focus-visible")
          ?.closest("details[open][data-experience]");

        // Keep the current links visible while a visitor is using the keyboard.
        if (focusedPanel && focusedPanel !== panel) return;
        panel.open = true;
      }}
    >
      {children}
    </details>
  );
}
