"use client";

import Image from "next/image";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Entry } from "../_content/entries";
import styles from "./experiences.module.css";

export function ExperienceGallery({
  entry,
  children,
}: {
  children: ReactNode;
  entry: Pick<Entry, "title" | "gallery">;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const slides = entry.gallery?.length ? entry.gallery : [null, null, null];

  const destination = useRef<number | null>(null);
  const [manual, setManual] = useState(false);
  useEffect(() => {
    const viewport = track.current;
    if (!viewport || manual || slides.length < 2) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let timer: number | undefined;
    let visible = false;
    function schedule() {
      window.clearInterval(timer);
      if (!visible || motion.matches || document.hidden || !viewport) return;
      timer = window.setInterval(() => {
        const width = viewport.clientWidth;
        const next =
          (Math.round(viewport.scrollLeft / width) + 1) % slides.length;
        viewport.scrollTo({ left: next * width, behavior: "smooth" });
      }, 5500);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    });
    observer.observe(viewport);
    motion.addEventListener("change", schedule);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      observer.disconnect();
      window.clearInterval(timer);
      motion.removeEventListener("change", schedule);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [manual, slides.length]);

  function goTo(index: number) {
    const viewport = track.current;
    if (!viewport) return;
    destination.current = (index + slides.length) % slides.length;
    viewport.scrollTo({
      left: destination.current * viewport.clientWidth,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }

  return (
    <div
      className={styles.gallery}
      role="region"
      onPointerDown={() => setManual(true)}
      onFocusCapture={() => setManual(true)}
      aria-roledescription="carousel"
      aria-label={`${entry.title} image gallery`}
    >
      <div
        className={styles.galleryTrack}
        ref={track}
        onPointerDown={() => {
          destination.current = null;
        }}
        onWheel={() => {
          destination.current = null;
          setManual(true);
        }}
        tabIndex={0}
        aria-label="Images. Use left and right arrow keys to browse."
        onScroll={() => {
          const viewport = track.current;
          if (viewport) {
            setCurrent(Math.round(viewport.scrollLeft / viewport.clientWidth));
          }
        }}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          const index = {
            ArrowLeft: current - 1,
            ArrowRight: current + 1,
            Home: 0,
            End: slides.length - 1,
          }[event.key];
          if (index !== undefined) {
            event.preventDefault();
            goTo(index);
          }
        }}
      >
        {slides.map((photo, index) => (
          <div
            className={styles.slide}
            key={photo?.src ?? index}
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${slides.length}${photo ? "" : ": image placeholder"}`}
            data-placeholder={!photo || undefined}
          >
            {photo ? (
              <Image
                src={photo.src}
                alt={photo.alt}
                unoptimized={photo.src.endsWith(".gif")}
                fill
                sizes="(max-width: 1150px) 90vw, 1060px"
              />
            ) : (
              <div className={styles.blankImage}>
                <svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
                  <rect x="5" y="6" width="30" height="28" rx="6" />
                  <circle cx="15" cy="15" r="3" />
                  <path d="m6 29 9-9 7 7 5-5 8 8" />
                </svg>
                <span>Image placeholder</span>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className={styles.galleryControls}>
        <span
          className={styles.imageCount}
          aria-live={manual ? "polite" : "off"}
          aria-atomic="true"
        >
          <span className="sr-only">Image </span>
          {current + 1} / {slides.length}
        </span>
        <div className={styles.galleryDots} aria-label="Choose an image">
          {slides.map((_, index) => (
            <button
              key={index}
              type="button"
              aria-label={`Show image ${index + 1}`}
              aria-pressed={current === index}
              onClick={() => goTo(index)}
            >
              <span />
            </button>
          ))}
        </div>
        <div className={styles.galleryArrows}>
          <button
            type="button"
            aria-label="Previous image"
            disabled={slides.length < 2}
            onClick={() => goTo((destination.current ?? current) - 1)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m14 6-6 6 6 6" />
            </svg>
          </button>
          <button
            type="button"
            aria-label="Next image"
            disabled={slides.length < 2}
            onClick={() => goTo((destination.current ?? current) + 1)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m10 6 6 6-6 6" />
            </svg>
          </button>
        </div>
      </div>
      {children}
    </div>
  );
}
