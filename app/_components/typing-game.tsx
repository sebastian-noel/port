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
  const [seconds, setSeconds] = useState(0);
  const composing = useRef(false);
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
  const shownTime = elapsedMs === null ? seconds : Math.floor(elapsedMs / 1000);

  useEffect(() => {
    const start = round.startedAt;
    if (start === null || !running) return;

    const timer = window.setInterval(() => {
      setSeconds(Math.floor((performance.now() - start) / 1000));
    }, 250);
    return () => window.clearInterval(timer);
  }, [round.startedAt, running]);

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
    setSeconds(0);
    if (windowRef.current) windowRef.current.scrollTop = 0;
    updateRound(newRound(choosePassage(currentRound.current.passage)));
    inputRef.current?.focus();
  }

  function edit(value: string) {
    const previous = currentRound.current;
    if (previous.finishedAt !== null) return;
    const normalized = value.toLowerCase().replace(/[^a-z ]/g, "");
    const text =
      previous.startedAt === null ? normalized.trimStart() : normalized;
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
      aria-labelledby="game-heading"
      className={`wrap ${styles.game}`}
      id="typing-game"
      onKeyDown={handleShortcut}
    >
      <header className={styles.header}>
        <h2 id="game-heading">Beat my typing speed</h2>
        <p>
          {passage.words.length} words · {winWpm} WPM to win
        </p>
      </header>

      <div className={styles.panel} data-finished={finished || undefined}>
        <div className={styles.hud}>
          <div className={styles.pace}>
            <span className={styles.ghostMark} aria-hidden="true" />
            {ghostWpm} WPM ghost
          </div>
          <div className={styles.progress} aria-hidden="true">
            <span>
              {finished ? passage.words.length : activeWordIndex + 1}/
              {passage.words.length}
            </span>
            <span>
              {Math.floor(shownTime / 60)}:
              {String(shownTime % 60).padStart(2, "0")}
            </span>
          </div>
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
            <div ref={trackRef} className={styles.passage}>
              {passage.words.map((word, index) => (
                <RaceWord
                  key={index}
                  target={word}
                  typed={typed[index] ?? ""}
                  active={!finished && index === activeWordIndex}
                  submitted={index < activeWordIndex || finished}
                  showCaret={focused && !finished && index === activeWordIndex}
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
            aria-describedby="game-passage game-instructions"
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

        <div className={styles.controls}>
          <div className={styles.feedback}>
            <p id="game-instructions" hidden={finished}>
              {running
                ? "Space moves to the next word."
                : "The race starts when you type."}
            </p>
            <div role="status" className={styles.result}>
              {finished && (
                <>
                  <strong>{won ? "You won" : "Try again"}</strong>
                  <span>{(Math.floor(wpm * 10) / 10).toFixed(1)} WPM</span>
                  <span>{accuracy}% accuracy</span>
                </>
              )}
            </div>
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
    </section>
  );
}
