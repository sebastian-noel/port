"use client";

import { type RefObject, useEffect, useRef } from "react";
import styles from "./typing-game.module.css";

type Keycap = readonly [code: string, label: string];

function letters(row: string): Keycap[] {
  return Array.from(row, (letter) => [`Key${letter.toUpperCase()}`, letter]);
}

const rows: Keycap[][] = [
  [...letters("qwertyuiop"), ["BracketLeft", "["], ["BracketRight", "]"]],
  [...letters("asdfghjkl"), ["Semicolon", ";"], ["Quote", "'"]],
  [...letters("zxcvbnm"), ["Comma", ","], ["Period", "."], ["Slash", "/"]],
  [["Space", "space"]],
];

const desktopKeyboard =
  "(min-width: 900px) and (hover: hover) and (pointer: fine)";

export function TypingKeyboard({
  gameRef,
}: {
  gameRef: RefObject<HTMLElement | null>;
}) {
  const keyboardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = gameRef.current;
    const keyboard = keyboardRef.current;
    if (!section || !keyboard) return;
    const game: HTMLElement = section;

    const desktop = window.matchMedia(desktopKeyboard);
    const keycaps = new Map(
      Array.from(
        keyboard.querySelectorAll<HTMLElement>("[data-code]"),
        (key) => [key.dataset.code, key],
      ),
    );
    const pressed = new Set<HTMLElement>();

    function press(event: KeyboardEvent) {
      const key = keycaps.get(event.code);
      if (!desktop.matches || !key || pressed.has(key)) return;
      pressed.add(key);
      key.dataset.pressed = "";
    }

    function release(event: KeyboardEvent) {
      const key = keycaps.get(event.code);
      if (key && pressed.delete(key)) delete key.dataset.pressed;
    }

    function clear() {
      for (const key of pressed) delete key.dataset.pressed;
      pressed.clear();
    }

    function leaveGame(event: FocusEvent) {
      if (
        !(event.relatedTarget instanceof Node) ||
        !game.contains(event.relatedTarget)
      )
        clear();
    }

    game.addEventListener("keydown", press);
    game.addEventListener("keyup", release);
    game.addEventListener("focusout", leaveGame);
    window.addEventListener("blur", clear);
    desktop.addEventListener("change", clear);
    return () => {
      game.removeEventListener("keydown", press);
      game.removeEventListener("keyup", release);
      game.removeEventListener("focusout", leaveGame);
      window.removeEventListener("blur", clear);
      desktop.removeEventListener("change", clear);
      clear();
    };
  }, [gameRef]);

  return (
    <div
      ref={keyboardRef}
      className={styles.keyboard}
      aria-hidden="true"
      data-race-keyboard=""
      onPointerDown={(event) => event.preventDefault()}
    >
      {rows.map((row) => (
        <div key={row[0][0]} className={styles.keyRow}>
          {row.map(([code, label]) => (
            <span key={code} className={styles.keycap} data-code={code}>
              {label}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
