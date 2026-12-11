"use client";

import { useEffect, useRef } from "react";

const flipDuration = 220;
const waveSpeed = 1.2;

export function TileField() {
  const root = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = root.current!;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let width = 0;
    let height = 0;
    const resize = new ResizeObserver(([entry]) => {
      if (
        canvas.dataset.wave === "active" &&
        (Math.round(entry.contentRect.width) !== width ||
          Math.round(entry.contentRect.height) !== height)
      )
        stop();
    });

    function stop() {
      if (canvas.dataset.wave !== "active") return;
      cancelAnimationFrame(frame);
      resize.disconnect();
      canvas.dataset.wave = "idle";
      canvas.width = canvas.height = 0;
      window.dispatchEvent(new Event("port:wave-complete"));
    }

    function wave(event: Event) {
      stop();
      const context = canvas.getContext("2d");
      if (media.matches || document.hidden || !context) {
        window.dispatchEvent(new Event("port:wave-complete"));
        return;
      }

      const bounds = canvas.getBoundingClientRect();
      width = Math.round(bounds.width);
      height = Math.round(bounds.height);
      if (!width || !height) {
        window.dispatchEvent(new Event("port:wave-complete"));
        return;
      }

      const origin = (event as CustomEvent<{ x: number; y: number }>).detail;
      const style = getComputedStyle(canvas);
      const colors = ["--sky", "--deep", "--on-canvas"].map((name) =>
        style.getPropertyValue(name).trim(),
      );
      const size = Math.max(18, Math.ceil(Math.sqrt((width * height) / 3000)));
      const tiles: { x: number; y: number; start: number; color: string }[] =
        [];
      let duration = 0;
      for (let row = 0; row * size < height; row++) {
        for (let col = 0; col * size < width; col++) {
          const x = (col + 0.5) * size;
          const y = (row + 0.5) * size;
          const start =
            Math.hypot(x - origin.x + bounds.left, y - origin.y + bounds.top) /
            waveSpeed;
          duration = Math.max(duration, start + flipDuration);
          tiles.push({
            x,
            y,
            start,
            color: colors[(tiles.length * 7 + row) % colors.length],
          });
        }
      }
      // Cap the temporary bitmap on ultrawide displays.
      const scale = Math.min(1, 1920 / width, 1200 / height);
      canvas.width = Math.ceil(width * scale);
      canvas.height = Math.ceil(height * scale);
      context.scale(scale, scale);
      canvas.dataset.wave = "active";
      resize.observe(canvas);
      tiles.sort((a, b) => a.start - b.start);
      let firstVisible = 0;
      let pastVisible = 0;
      const began = performance.now();
      const draw = (now: number) => {
        const elapsed = now - began;
        if (elapsed >= duration) {
          stop();
          return;
        }
        context.clearRect(0, 0, width, height);
        // Only the tiles in the moving ring show their colored reverse face.
        while (
          pastVisible < tiles.length &&
          tiles[pastVisible].start < elapsed - flipDuration * 0.25
        )
          pastVisible++;
        while (
          firstVisible < pastVisible &&
          tiles[firstVisible].start <= elapsed - flipDuration * 0.75
        )
          firstVisible++;
        for (let index = firstVisible; index < pastVisible; index++) {
          const tile = tiles[index];
          const progress = (elapsed - tile.start) / flipDuration;
          const face = -(size - 2) * Math.cos(progress * 2 * Math.PI);
          context.fillStyle = tile.color;
          context.fillRect(
            tile.x - face / 2,
            tile.y - size / 2 + 1,
            face,
            size - 2,
          );
        }
        frame = requestAnimationFrame(draw);
      };
      frame = requestAnimationFrame(draw);
    }

    function stopIfHidden() {
      if (document.hidden || media.matches) stop();
    }
    window.addEventListener("port:intro-complete", wave);
    window.addEventListener("port:cancel-intro", stop);
    document.addEventListener("visibilitychange", stopIfHidden);
    media.addEventListener("change", stopIfHidden);
    return () => {
      stop();
      window.removeEventListener("port:intro-complete", wave);
      window.removeEventListener("port:cancel-intro", stop);
      document.removeEventListener("visibilitychange", stopIfHidden);
      media.removeEventListener("change", stopIfHidden);
    };
  }, []);

  return (
    <canvas
      ref={root}
      className="tile-field"
      aria-hidden="true"
      data-wave="idle"
      width={0}
      height={0}
    />
  );
}
