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
  countNewKeystrokes,
  scoreWpm,
  ghostWpm,
  initialPassage,
  isPassageComplete,
  makePassageFromText,
  normalizeTypingInput,
  shufflePassages,
} from "../_lib/typing-race";
import { typingPassages } from "../_content/typing-passages";
import { typingEdit } from "../_lib/ranked-typing-contract";
import { useRankedTyping } from "../_lib/use-ranked-typing";
import { TypingGhost } from "./typing-ghost";
import { TypingKeyboard } from "./typing-keyboard";
import styles from "./typing-game.module.css";

type Round = {
  passage: string;
  text: string;
  startedAt: number | null;
  finishedAt: number | null;
  elapsedMs: number;
  totalKeys: number;
  correctKeys: number;
};

function newRound(passage: string): Round {
  return {
    passage,
    text: "",
    startedAt: null,
    finishedAt: null,
    elapsedMs: 0,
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
  const [round, setRound] = useState(() =>
    newRound(typingPassages[initialPassage]),
  );
  const currentRound = useRef(round);
  const ranked = useRankedTyping();
  const [initials, setInitials] = useState("");
  const [countdown, setCountdown] = useState(3);

  useEffect(() => {
    // Shuffle in the browser so a cached server page never fixes the order.
    const frame = requestAnimationFrame(() => {
      const [first] = shufflePassages();
      const next = newRound(typingPassages[first]);
      currentRound.current = next;
      setRound(next);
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
  const passage = useMemo(
    () => makePassageFromText(round.passage),
    [round.passage],
  );
  const typed = round.text.split(" ");
  const extras = passage.words.map((word, index) =>
    Math.max(0, (typed[index]?.length ?? 0) - word.length),
  );
  const layoutKey = extras.join(",");
  const finished = ranked.phase === "finished";
  const running = ranked.phase === "running";
  const started = ranked.phase === "countdown" || running;
  const checking = ranked.phase === "verifying";
  const activeWordIndex = Math.min(typed.length, passage.words.length) - 1;
  const result = ranked.result;
  const hasVerifiedScore =
    result?.elapsed_ms != null && result.credited_characters != null;
  const provisional =
    (checking || ranked.phase === "finish-error") && round.finishedAt !== null;
  const showScore = hasVerifiedScore || provisional;
  const wpm = hasVerifiedScore
    ? (result.credited_characters! * 12000) / result.elapsed_ms!
    : scoreWpm(passage.words, typed, round.elapsedMs);
  const totalKeys = hasVerifiedScore
    ? (result.total_keys ?? 0)
    : round.totalKeys;
  const correctKeys = hasVerifiedScore
    ? (result.correct_keys ?? 0)
    : round.correctKeys;
  const accuracy = totalKeys
    ? Math.floor((1000 * correctKeys) / totalKeys) / 10
    : 0;
  const won = result?.status === "won";
  const month = ranked.live?.month;
  const monthLabel = month
    ? new Date(month + "-15T12:00:00Z").toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
        timeZone: "America/New_York",
      })
    : "";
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

  useEffect(() => {
    if (ranked.phase !== "countdown" || round.startedAt === null) return;
    const start = round.startedAt;
    const tick = () =>
      setCountdown(
        Math.max(1, Math.min(3, Math.ceil((start - performance.now()) / 1000))),
      );
    const timer = window.setInterval(tick, 50);
    return () => clearInterval(timer);
  }, [ranked.phase, round.startedAt]);

  function updateRound(next: Round) {
    currentRound.current = next;
    setRound(next);
  }

  function restart() {
    composing.current = false;
    setDraft(null);
    inputRef.current?.focus();
    void ranked.start((attempt, startedAt) => {
      setInitials("");
      setCountdown(
        Math.max(
          1,
          Math.min(3, Math.ceil((startedAt - performance.now()) / 1000)),
        ),
      );
      updateRound({ ...newRound(attempt.passage), startedAt });
      inputRef.current?.focus();
    });
  }

  function edit(value: string) {
    const previous = currentRound.current;
    if (!running || previous.startedAt === null || previous.finishedAt !== null)
      return;
    const text = normalizeTypingInput(value);
    if (text === previous.text || text.length > 400) return;
    const now = performance.now();
    const words = text.split(" ");
    if (
      words.length > passage.words.length &&
      (words.length !== passage.words.length + 1 || words.at(-1) !== "")
    )
      return;
    const complete = isPassageComplete(passage.words, words);
    const elapsedMs = Math.max(0, Math.floor(now - previous.startedAt));
    const keys = countNewKeystrokes(previous.text, text, passage.words);
    if (!ranked.record(typingEdit(previous.text, text, elapsedMs))) return;
    updateRound({
      ...previous,
      text: words.slice(0, passage.words.length).join(" "),
      finishedAt: complete ? now : null,
      elapsedMs,
      totalKeys: previous.totalKeys + keys.total,
      correctKeys: previous.correctKeys + keys.correct,
    });
    if (complete) void ranked.finish();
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

        <div
          className={styles.globalStats}
          aria-label="Global typing statistics"
        >
          {[
            ["Global attempts", ranked.live?.attempts.toLocaleString()],
            ["Global wins", ranked.live?.wins.toLocaleString()],
            [
              "Global win rate",
              ranked.live ? ranked.live.winRate.toFixed(1) + "%" : undefined,
            ],
          ].map(([label, value]) => (
            <div key={label}>
              <strong>{value ?? "—"}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
        <p className={styles.globalNote}>
          Across all visitors, not just your session.
        </p>
        {ranked.stale && (
          <p className={styles.connection}>Live statistics reconnecting…</p>
        )}
        <div className={styles.layout}>
          <div className={styles.race} data-finished={finished || undefined}>
            <p className="sr-only" id="game-passage">
              {passage.text}
            </p>
            <div className={styles.startSlot}>
              {ranked.phase === "ready" && (
                <button
                  className={styles.startButton}
                  type="button"
                  disabled={!ranked.live?.available || ranked.stale}
                  onClick={restart}
                >
                  Start race
                </button>
              )}
              {ranked.phase === "starting" && <span>Starting race…</span>}
              {ranked.phase === "countdown" && (
                <span
                  className={styles.countdown}
                  role="status"
                  aria-label={`Race starts in ${countdown}`}
                >
                  {countdown}
                </span>
              )}
              {(finished || checking || ranked.phase === "finish-error") && (
                <div className={styles.topResults}>
                  <div role="status" className={styles.result}>
                    {finished && (
                      <strong>{won ? "You won" : "Race lost"}</strong>
                    )}
                    {checking && <small>Verifying result…</small>}
                    {provisional && !checking && (
                      <small>Estimated · verification pending</small>
                    )}
                    {showScore && (
                      <div
                        className={styles.metrics}
                        data-estimated={provisional || undefined}
                      >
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
                    )}
                    {ranked.error && <small>{ranked.error}</small>}
                  </div>
                  {(finished || provisional) && (
                    <button
                      ref={actionRef}
                      type="button"
                      disabled={!finished}
                      onClick={restart}
                    >
                      Try again
                    </button>
                  )}
                  {ranked.phase === "finish-error" && (
                    <button type="button" onClick={() => void ranked.finish()}>
                      Retry verification
                    </button>
                  )}
                </div>
              )}
              {ranked.phase === "ready" && !ranked.live?.available && (
                <small>Ranked races are temporarily unavailable.</small>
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
                        focused && running && index === activeWordIndex
                      }
                    />
                  ))}
                  <TypingGhost
                    trackRef={trackRef}
                    passage={passage.text}
                    layoutKey={layoutKey}
                    startedAt={
                      started ||
                      checking ||
                      finished ||
                      ranked.phase === "finish-error"
                        ? round.startedAt
                        : null
                    }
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
                disabled={!ranked.live?.available && ranked.phase === "ready"}
                aria-disabled={!running}
                tabIndex={finished ? -1 : undefined}
                value={draft ?? round.text}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  if (composing.current && running) setDraft(value);
                  else edit(value);
                }}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onPaste={(event) => event.preventDefault()}
                onBeforeInput={(event) => {
                  if (!running) event.preventDefault();
                }}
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
              {!finished && !provisional && (
                <span className={styles.pace}>
                  <i className={styles.ghostMark} aria-hidden="true" />
                  {ghostWpm} WPM ghost · My average typing speed
                </span>
              )}
              {started && (
                <button ref={actionRef} type="button" onClick={restart}>
                  Restart
                </button>
              )}
              {!finished && !provisional && ranked.error && (
                <small role="status">{ranked.error}</small>
              )}
              {finished && won && result?.qualifies && !ranked.claimStatus && (
                <form
                  className={styles.claim}
                  onSubmit={(event) => {
                    event.preventDefault();
                    void ranked.claim(initials);
                  }}
                >
                  <label htmlFor="typing-initials">
                    You qualified for the leaderboard!
                  </label>
                  <div>
                    <input
                      id="typing-initials"
                      aria-label="Two-letter initials"
                      value={initials}
                      onChange={(event) =>
                        setInitials(
                          event.target.value
                            .toUpperCase()
                            .replace(/[^A-Z]/g, "")
                            .slice(0, 2),
                        )
                      }
                      maxLength={2}
                      autoComplete="off"
                      placeholder="AA"
                    />
                    <button type="submit" disabled={initials.length !== 2}>
                      Submit
                    </button>
                  </div>
                </form>
              )}
              {ranked.claimStatus && (
                <small role="status">{ranked.claimStatus}</small>
              )}
              {started || ranked.phase === "ready" ? (
                <small className={styles.restartHint}>
                  Press <kbd>Tab</kbd> then <kbd>Enter</kbd> to restart while
                  typing.
                </small>
              ) : null}
            </div>
          </div>
          <aside
            className={styles.leaderboard}
            aria-labelledby="game-leaderboard"
          >
            <h3 id="game-leaderboard">Leaderboard</h3>
            {monthLabel && <p>{monthLabel}</p>}
            {ranked.live?.entries.length ? (
              <ol className={styles.rankList}>
                {ranked.live.entries.map((entry, index) => (
                  <li key={index}>
                    <span>{index + 1}.</span>
                    <strong>{entry.initials}</strong>
                    <span>
                      {(Math.floor(entry.wpm * 10) / 10).toFixed(1)}{" "}
                      <small>WPM</small>
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p>
                {ranked.live
                  ? "No verified wins yet."
                  : "Connecting to leaderboard…"}
              </p>
            )}
          </aside>
        </div>
      </div>
    </section>
  );
}
