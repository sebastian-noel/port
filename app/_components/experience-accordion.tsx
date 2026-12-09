"use client";

import { useRef, type ReactNode } from "react";
import styles from "./showcase.module.css";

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
  const openedByHover = useRef(false);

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
        if (panel.open || (focusedPanel && focusedPanel !== panel)) return;
        panel.open = true;
        openedByHover.current = true;
      }}
      onPointerLeave={() => {
        openedByHover.current = false;
      }}
    >
      <summary
        className={styles.experienceTrigger}
        onClick={(event) => {
          // A desktop click can land on the same panel the pointer just opened.
          if (
            openedByHover.current &&
            event.detail > 0 &&
            (!(event.nativeEvent instanceof PointerEvent) ||
              event.nativeEvent.pointerType === "mouse")
          ) {
            event.preventDefault();
          }
          openedByHover.current = false;
        }}
      >
        {label}
      </summary>
      {children}
    </details>
  );
}
