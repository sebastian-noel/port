"use client";

import {
  type CSSProperties,
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type PassageId,
  countNewKeystrokes,
  ghostWpm,
  initialPassage,
  makePassage,
  scoreWpm,
  shufflePassages,
  winWpm,
} from "../_lib/typing-race";
import { TypingGhost } from "./typing-ghost";
import { TypingKeyboard } from "./typing-keyboard";
import styles from "./typing-game.module.css";

type Round = {
  passage: PassageId;
  text: string;
  startedAt: number | null;
  finishedAt: number | null;
  totalKeys: number;
  correctKeys: number;
};

function newRound(passage: PassageId): Round {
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
              showCaret && index === typed.length
                ? "before"
                : showCaret &&
                    index === target.length - 1 &&
                    typed.length === target.length
                  ? "after"
                  : undefined
            }
          >
            {letter}
          </span>
        );
      })}
      {Array.from(typed.slice(target.length), (letter, index) => (
        <span
          key={target.length + index}
          className={styles.letter}
          data-race-extra=""
          data-state="incorrect"
          data-caret={
            showCaret && index === typed.length - target.length - 1
              ? "after"
              : undefined
          }
        >
          {letter}
        </span>
      ))}
    </span>
  );
});

export function TypingGame() {
  const [round, setRound] = useState(() => newRound(initialPassage));
  const currentRound = useRef(round);
  const remainingPassages = useRef<PassageId[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Shuffle in the browser so a cached server page never fixes the order.
    const frame = requestAnimationFrame(() => {
      const [first, ...remaining] = shufflePassages();
      remainingPassages.current = remaining;
      const next = newRound(first);
      currentRound.current = next;
      setRound(next);
      setReady(true);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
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
  const extras = passage.words.map((word, index) =>
    Math.max(0, (typed[index]?.length ?? 0) - word.length),
  );
  const layoutKey = extras.join(",");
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

  const activeLength = typed[activeWordIndex]?.length ?? 0;

  useLayoutEffect(() => {
    const viewport = windowRef.current;
    const track = trackRef.current;
    if (!viewport || !track) return;

    function followActiveLine() {
      const active = track!.querySelector("[data-active]");
      if (!active) return;
      const letters = active.querySelectorAll(
        "[data-race-letter], [data-race-extra]",
      );
      const position = Math.min(activeLength, letters.length - 1);
      const letter = letters[position];
      if (!letter) return;
      const lineTop =
        letter.getBoundingClientRect().top - track!.getBoundingClientRect().top;
      viewport!.scrollTop = Math.min(
        lineTop,
        viewport!.scrollHeight - viewport!.clientHeight,
      );
    }

    followActiveLine();
    const resize = new ResizeObserver(followActiveLine);
    resize.observe(track);
    return () => resize.disconnect();
  }, [activeWordIndex, activeLength, layoutKey, round.passage, finished]);

  useLayoutEffect(() => {
    if (finished) actionRef.current?.focus();
  }, [finished]);

  function updateRound(next: Round) {
    currentRound.current = next;
    setRound(next);
  }

  function restart() {
    composing.current = false;
    setDraft(null);
    if (!remainingPassages.current.length) {
      remainingPassages.current = shufflePassages(currentRound.current.passage);
    }
    const next = remainingPassages.current.shift()!;
    updateRound(newRound(next));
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
  }

  return (
    <section
      ref={gameRef}
      aria-labelledby="game-heading"
      className={styles.game}
      id="typing-game"
    >
      <div className={styles.content}>
        <header className={styles.intro}>
          <h2 id="game-heading" className={styles.title}>
            Speed Type Test
          </h2>
          <p>Can you beat me in a typing speed test?</p>
        </header>

        <div className={styles.layout}>
          <div className={styles.race} data-finished={finished || undefined}>
            <p className="sr-only" id="game-passage">
              {passage.text}
            </p>
            <div className={styles.startSlot}>
              {!running && !finished && (
                <button
                  className={styles.startButton}
                  type="button"
                  disabled={!ready}
                  onClick={() => inputRef.current?.focus()}
                >
                  Start race
                </button>
              )}
            </div>
            <div
              className={styles.playfield}
              style={{ "--line-width": passage.widest } as CSSProperties}
            >
              <div
                ref={windowRef}
                className={styles.passageWindow}
                data-race-window=""
                style={{ visibility: ready ? "visible" : "hidden" }}
                aria-hidden="true"
              >
                <div
                  ref={trackRef}
                  className={styles.passage}
                  data-race-track=""
                  key={round.passage}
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
                    layoutKey={layoutKey}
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
                disabled={!ready}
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
            <TypingKeyboard gameRef={gameRef} />
            <div className={styles.controls}>
              <div role="status" className={styles.result}>
                {finished && (
                  <>
                    {won && <strong>You won</strong>}
                    <div className={styles.metrics}>
                      <div>
                        <strong>
                          {(Math.floor(wpm * 10) / 10).toFixed(1)}
                        </strong>
                        <span>WPM</span>
                      </div>
                      <div>
                        <strong>{accuracy}%</strong>
                        <span>Accuracy</span>
                      </div>
                    </div>
                  </>
                )}
              </div>
              {!finished && (
                <span className={styles.pace}>
                  <i className={styles.ghostMark} aria-hidden="true" />
                  {ghostWpm} WPM ghost · My average typing speed
                </span>
              )}
              {(running || finished) && (
                <button ref={actionRef} type="button" onClick={restart}>
                  {finished ? "Try again" : "Restart"}
                </button>
              )}
              {!finished && (
                <small className={styles.restartHint}>
                  Press <kbd>Tab</kbd> then <kbd>Enter</kbd> to restart while
                  typing.
                </small>
              )}
            </div>
          </div>
          <aside
            className={styles.leaderboard}
            aria-labelledby="game-leaderboard"
          >
            <h3 id="game-leaderboard">Leaderboard</h3>
            <p>Ranked races coming soon.</p>
          </aside>
        </div>
      </div>
    </section>
  );
}
