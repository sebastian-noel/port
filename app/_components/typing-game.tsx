"use client";

import {
  type KeyboardEvent,
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  choosePassage,
  countNewKeystrokes,
  ghostWpm,
  makePassage,
  scoreWpm,
  winWpm,
} from "../_lib/typing-race";
import { TypingGhost } from "./typing-ghost";
import { TypingKeyboard } from "./typing-keyboard";
import styles from "./typing-game.module.css";

type Round = {
  passage: number;
  text: string;
  startedAt: number | null;
  finishedAt: number | null;
  totalKeys: number;
  correctKeys: number;
};

function newRound(passage: number): Round {
  return {
    passage,
    text: "",
    startedAt: null,
    finishedAt: null,
    totalKeys: 0,
    correctKeys: 0,
  };
}

const RaceWord = memo(function RaceWord({
  target,
  typed,
  active,
  submitted,
  showCaret,
}: {
  target: string;
  typed: string;
  active: boolean;
  submitted: boolean;
  showCaret: boolean;
}) {
  return (
    <span
      data-race-word=""
      data-active={active || undefined}
      data-extra={typed.length > target.length || undefined}
      className={styles.word}
    >
      {Array.from(target, (letter, index) => {
        let state;
        if (index < typed.length) {
          state = typed[index] === letter ? "correct" : "incorrect";
        } else if (submitted) {
          state = "missed";
        }

        return (
          <span
            key={index}
            className={styles.letter}
            data-race-letter=""
            data-state={state}
            data-caret={
              showCaret && index === typed.length ? "before" : undefined
            }
          >
            {letter}
          </span>
        );
      })}
      {showCaret && typed.length >= target.length && (
        <i className={styles.endCaret} />
      )}
    </span>
  );
});

export function TypingGame() {
  const [round, setRound] = useState(() => newRound(0));
  const currentRound = useRef(round);
  const [draft, setDraft] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const composing = useRef(false);
  const gameRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const windowRef = useRef<HTMLDivElement>(null);
  const passage = useMemo(() => makePassage(round.passage), [round.passage]);
  const typed = round.text.split(" ");
  const finished = round.finishedAt !== null;
  const running = round.startedAt !== null && !finished;
  const activeWordIndex = Math.min(typed.length, passage.words.length) - 1;
  const elapsedMs =
    round.finishedAt !== null && round.startedAt !== null
      ? round.finishedAt - round.startedAt
      : null;
  const wpm =
    elapsedMs === null ? 0 : scoreWpm(passage.words, typed, elapsedMs);
  const won = wpm >= winWpm;
  const accuracy = round.totalKeys
    ? Math.round((round.correctKeys / round.totalKeys) * 100)
    : 0;
  const progress = finished ? 1 : activeWordIndex / passage.words.length;

  useEffect(() => {
    const game = gameRef.current;
    if (!game || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let animations: Animation[] = [];
    function settle() {
      animations.forEach((animation) => animation.cancel());
      animations = [];
    }
    const reveal = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        reveal.disconnect();
        if (game.contains(document.activeElement)) return;
        animations = Array.from(
          game.querySelectorAll("[data-race-reveal]"),
          (item, index) =>
            item.animate(
              [
                { opacity: 0.42, transform: "translateY(18px)" },
                { opacity: 1, transform: "translateY(0)" },
              ],
              {
                delay: index * 70,
                duration: 560,
                easing: "cubic-bezier(0.16, 1, 0.3, 1)",
                fill: "backwards",
              },
            ),
        );
      },
      { threshold: 0.08 },
    );
    reveal.observe(game);
    game.addEventListener("focusin", settle);
    return () => {
      reveal.disconnect();
      game.removeEventListener("focusin", settle);
      settle();
    };
  }, []);

  useLayoutEffect(() => {
    const track = trackRef.current;
    const viewport = windowRef.current;
    const active = track?.querySelector<HTMLElement>("[data-active]");
    if (!active || !track || !viewport) return;

    if (active.offsetTop < viewport.scrollTop) {
      viewport.scrollTop = active.offsetTop;
    } else if (
      active.offsetTop + active.offsetHeight >
      viewport.scrollTop + viewport.clientHeight
    ) {
      viewport.scrollTop =
        active.offsetTop + active.offsetHeight - viewport.clientHeight;
    }
  }, [activeWordIndex, round.passage, finished]);

  function updateRound(next: Round) {
    currentRound.current = next;
    setRound(next);
  }

  function restart() {
    composing.current = false;
    setDraft(null);
    if (windowRef.current) windowRef.current.scrollTop = 0;
    updateRound(newRound(choosePassage(currentRound.current.passage)));
    inputRef.current?.focus();
  }

  function edit(value: string) {
    const previous = currentRound.current;
    if (previous.finishedAt !== null) return;
    // Spaces separate started words. Apply the same rule to desktop and mobile input.
    const text = value
      .toLowerCase()
      .replace(/[^a-z ]/g, "")
      .replace(/ {2,}/g, " ")
      .trimStart();
    if (text === previous.text) return;

    const now = performance.now();
    const words = text.split(" ");
    const last = passage.words.length - 1;
    const complete =
      words.length > passage.words.length ||
      (words.length === passage.words.length &&
        words[last] === passage.words[last]);
    const keys = countNewKeystrokes(previous.text, text, passage.words);
    updateRound({
      passage: previous.passage,
      text: words.slice(0, passage.words.length).join(" "),
      startedAt: previous.startedAt ?? now,
      finishedAt: complete ? now : null,
      totalKeys: previous.totalKeys + keys.total,
      correctKeys: previous.correctKeys + keys.correct,
    });
    if (complete) actionRef.current?.focus({ preventScroll: true });
  }

  function handleShortcut(event: KeyboardEvent<HTMLElement>) {
    if (
      event.key !== "Enter" ||
      !event.shiftKey ||
      event.nativeEvent.isComposing
    ) {
      return;
    }
    event.preventDefault();
    if (!event.repeat) restart();
  }

  return (
    <section
      ref={gameRef}
      aria-labelledby="game-heading"
      className={styles.game}
      id="typing-game"
      onKeyDown={handleShortcut}
    >
      <div className={styles.content}>
        <h2
          id="game-heading"
          aria-label="Ghostwriter"
          className={styles.title}
          data-race-reveal=""
        >
          Ghost<span>writer</span>
        </h2>

        <div className={styles.layout}>
          <div
            className={styles.race}
            data-finished={finished || undefined}
            data-race-reveal=""
          >
            <div className={styles.hud}>
              <span className={styles.pace}>
                <i className={styles.playerMark} aria-hidden="true" />
                You
              </span>
              <span className={styles.pace}>
                <i className={styles.ghostMark} aria-hidden="true" />
                {ghostWpm} WPM ghost
              </span>
            </div>
            <p className="sr-only" id="game-passage">
              {passage.text}
            </p>
            <div className={styles.playfield}>
              <div
                ref={windowRef}
                className={styles.passageWindow}
                aria-hidden="true"
              >
                <div
                  ref={trackRef}
                  className={styles.passage}
                  key={round.passage}
                  data-fresh={round.passage !== 0 || undefined}
                >
                  {passage.words.map((word, index) => (
                    <RaceWord
                      key={index}
                      target={word}
                      typed={typed[index] ?? ""}
                      active={!finished && index === activeWordIndex}
                      submitted={index < activeWordIndex || finished}
                      showCaret={
                        focused && !finished && index === activeWordIndex
                      }
                    />
                  ))}
                  <TypingGhost
                    trackRef={trackRef}
                    passage={passage.text}
                    startedAt={round.startedAt}
                    finishedAt={round.finishedAt}
                  />
                </div>
              </div>
              <input
                ref={inputRef}
                className={styles.input}
                aria-label="Type the passage"
                aria-describedby="game-passage"
                autoCapitalize="none"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                inputMode="text"
                maxLength={400}
                readOnly={finished}
                tabIndex={finished ? -1 : undefined}
                value={draft ?? round.text}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  if (composing.current) setDraft(value);
                  else edit(value);
                }}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onPaste={(event) => event.preventDefault()}
                onDrop={(event) => event.preventDefault()}
                onCompositionStart={() => {
                  composing.current = true;
                }}
                onCompositionEnd={(event) => {
                  composing.current = false;
                  setDraft(null);
                  edit(event.currentTarget.value);
                }}
              />
            </div>
            <div className={styles.progress} aria-hidden="true">
              <span style={{ transform: `scaleX(${progress})` }} />
            </div>
            <div className={styles.controls}>
              <div role="status" className={styles.result}>
                {finished && (
                  <>
                    <strong>{won ? "You won" : "Try again"}</strong>
                    <span>{(Math.floor(wpm * 10) / 10).toFixed(1)} WPM</span>
                    <span>{accuracy}% accuracy</span>
                  </>
                )}
              </div>
              <div className={styles.actions}>
                <kbd>Shift + Enter</kbd>
                <button
                  ref={actionRef}
                  type="button"
                  aria-keyshortcuts="Shift+Enter"
                  onClick={() => {
                    if (running || finished) restart();
                    else inputRef.current?.focus();
                  }}
                >
                  {finished ? "Race again" : running ? "Restart" : "Start race"}
                </button>
              </div>
            </div>
          </div>
          <aside
            className={styles.leaderboard}
            aria-labelledby="game-leaderboard"
            data-race-reveal=""
          >
            <h3 id="game-leaderboard">Leaderboard</h3>
            <p>Ranked races coming soon.</p>
          </aside>
        </div>
        <TypingKeyboard gameRef={gameRef} />
      </div>
    </section>
  );
}
