"use client";

import { useLayoutEffect, useRef } from "react";
import { charactersPerWord, ghostWpm } from "../_lib/typing-race";
import styles from "./typing-game.module.css";

type Point = { x: number; y: number };

function readTrack(track: HTMLElement) {
  const points: Point[] = [];
  const bounds = track.getBoundingClientRect();

  for (const word of track.querySelectorAll<HTMLElement>("[data-race-word]")) {
    const letters = word.querySelectorAll<HTMLElement>("[data-race-letter]");
    for (const letter of letters) {
      const box = letter.getBoundingClientRect();
      points.push({ x: box.left - bounds.left, y: box.top - bounds.top });
    }

    const last = letters[letters.length - 1].getBoundingClientRect();
    points.push({ x: last.right - bounds.left, y: last.top - bounds.top });
  }

  return points;
}

export function TypingGhost({
  passage,
  layoutKey,
  lostCredit,
  startedAt,
  finishedAt,
}: {
  passage: string;
  layoutKey: string;
  lostCredit: number;
  startedAt: number | null;
  finishedAt: number | null;
}) {
  const cursorRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const cursor = cursorRef.current;
    // A newly assigned passage remounts the track. The cursor's DOM parent is
    // already present even before the ancestor ref is attached.
    const track = cursor?.parentElement;
    if (!track || !cursor || startedAt === null) return;

    const element = cursor;
    const field = track;
    const start = startedAt;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let points = readTrack(track);
    let frame = 0;

    function paint(now: number) {
      const elapsed = Math.max(0, (finishedAt ?? now) - start);
      const distance = Math.min(
        (elapsed * ghostWpm * charactersPerWord) / 60_000 + lostCredit,
        passage.length,
      );
      const index = Math.floor(distance);
      const from = points[index];
      const to = points[index + 1] ?? from;
      const progress = reducedMotion.matches ? 0 : distance - index;
      const width =
        to.y === from.y
          ? to.x - from.x
          : Math.min(points[1].x - points[0].x, field.clientWidth - from.x);

      element.style.transform = `translate3d(${from.x + width * progress}px, ${from.y}px, 0)`;
      if (finishedAt === null && distance < passage.length) {
        frame = requestAnimationFrame(paint);
      }
    }

    const resize = new ResizeObserver(() => {
      points = readTrack(track);
      cancelAnimationFrame(frame);
      paint(performance.now());
    });
    resize.observe(track);
    paint(performance.now());

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
    };
  }, [passage, layoutKey, lostCredit, startedAt, finishedAt]);

  return (
    <span
      ref={cursorRef}
      className={styles.ghost}
      aria-hidden="true"
      data-race-ghost=""
      hidden={startedAt === null}
    />
  );
}
