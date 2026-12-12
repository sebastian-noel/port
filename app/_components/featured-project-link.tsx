"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./showcase.module.css";

export function FeaturedProjectLink({
  slug,
  children,
}: {
  slug: string;
  children: ReactNode;
}) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function clearHoverTimer() {
    clearTimeout(timer.current);
    timer.current = undefined;
  }
  useEffect(() => clearHoverTimer, []);

  return (
    <Link
      data-analytics="featured"
      href={`/projects/${slug}`}
      aria-labelledby={`${slug}-title`}
      className={styles.projectLink}
      data-project-reveal
      data-hovered={hovered || undefined}
      prefetch={hovered || focused ? null : false}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPointerMove={(event) => {
        if (
          hovered ||
          timer.current !== undefined ||
          event.pointerType !== "mouse" ||
          event.buttons
        )
          return;
        const link = event.currentTarget;
        const top = window.scrollY;
        // Scrolling a card under a resting pointer should neither lift it nor fetch a case study.
        timer.current = setTimeout(() => {
          timer.current = undefined;
          if (window.scrollY === top && link.matches(":hover"))
            setHovered(true);
        }, 60);
      }}
      onPointerLeave={() => {
        clearHoverTimer();
        setHovered(false);
      }}
    >
      {children}
    </Link>
  );
}
