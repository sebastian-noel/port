"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  LiveTypingState,
  RankedAttempt,
  RankedResult,
  TypingEdit,
} from "./ranked-typing-contract";

type StartResponse = {
  attempt: RankedAttempt;
  serverNow: number;
  state: LiveTypingState | null;
};
type FinishResponse = { result: RankedResult; state: LiveTypingState | null };
type ClaimResponse = { claim: string; state: LiveTypingState | null };
type Batch = { sequence: number; edits: TypingEdit[] };
type Prepared = { passage: string; requestId: string; ticket: string };
type Active = {
  accepted?: Promise<RankedAttempt>;
  serverStart: number;
  deadline: number;
  edits: TypingEdit[];
  batches: Batch[];
  sequence: number;
  draining: Promise<void> | null;
};

class RequestError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

async function request<T>(action: string, body?: object): Promise<T> {
  const response = await fetch("/api/typing/" + action, {
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const payload = await response.json();
  if (!response.ok)
    throw new RequestError(payload.error ?? "unavailable", response.status);
  return payload as T;
}

function message(error: unknown) {
  if (error instanceof RequestError && error.code === "rate_limited")
    return "Too many starts. Please wait a minute and try again.";
  return "Connection interrupted. Please try again.";
}

export function useRankedTyping(onPrepared: (passage: string) => void) {
  const [live, setLive] = useState<LiveTypingState | null>(null);
  const [stale, setStale] = useState(false);
  const [phase, setPhase] = useState<
    | "ready"
    | "preparing"
    | "running"
    | "verifying"
    | "finished"
    | "finish-error"
  >("ready");
  const [error, setError] = useState("");
  const [result, setResult] = useState<RankedResult | null>(null);
  const [claimStatus, setClaimStatus] = useState("");
  const active = useRef<Active | null>(null);
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const offer = useRef<Prepared | null>(null);
  const preparing = useRef(false);
  const busy = useRef(false);
  const currentPhase = useRef(phase);
  const visible = useRef(false);
  const refreshing = useRef(false);
  const applyState = useCallback((next: LiveTypingState) => {
    setLive((previous) =>
      !previous || next.observedAt >= previous.observedAt ? next : previous,
    );
  }, []);

  function move(next: typeof phase) {
    currentPhase.current = next;
    setPhase(next);
  }
  const prepare = useCallback(async () => {
    if (preparing.current || offer.current || currentPhase.current !== "ready")
      return;
    preparing.current = true;
    try {
      const next = await request<Prepared>("prepare", {});
      offer.current = next;
      onPrepared(next.passage);
      setPrepared(next);
      setError("");
    } catch (err) {
      setError(message(err));
    } finally {
      preparing.current = false;
    }
  }, [onPrepared]);
  const refresh = useCallback(async () => {
    if (refreshing.current) return;
    refreshing.current = true;
    try {
      const next = await request<LiveTypingState>("state");
      applyState(next);
      if (next.available) void prepare();
      setStale(false);
    } catch {
      setStale(true);
    } finally {
      refreshing.current = false;
    }
  }, [applyState, prepare]);

  useEffect(() => {
    const section = document.getElementById("typing-game");
    if (!section) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible.current = entry.isIntersecting;
        if (entry.isIntersecting) void refresh();
      },
      { rootMargin: "250px" },
    );
    observer.observe(section);
    const interval = window.setInterval(() => {
      if (visible.current && !document.hidden) void refresh();
    }, 5000);
    const onFocus = () => {
      if (visible.current) void refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      observer.disconnect();
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);

  function seal(race: Active) {
    if (race.edits.length === 0) return;
    if (race.sequence >= 32) throw new RequestError("batch_limit", 422);
    race.batches.push({ sequence: ++race.sequence, edits: race.edits });
    race.edits = [];
  }

  const drain = useCallback((race: Active) => {
    if (race.draining) return race.draining;
    const work = async () => {
      const attempt = await race.accepted!;
      while (race.batches.length && active.current === race) {
        const batch = race.batches[0];
        // Never send a client timestamp ahead of the server's accepted start.
        const delay =
          race.serverStart + batch.edits.at(-1)!.elapsedMs - performance.now();
        if (delay > 0)
          await new Promise((resolve) => setTimeout(resolve, delay));
        if (active.current !== race) return;
        await request("batch", {
          attemptId: attempt.attempt_id,
          ...batch,
        });
        race.batches.shift();
      }
    };
    const promise = work().finally(() => {
      race.draining = null;
    });
    race.draining = promise;
    return promise;
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const race = active.current;
      if (!race || currentPhase.current !== "running") return;
      try {
        seal(race);
        void drain(race).catch(() => setStale(true));
      } catch {
        setError("This attempt has reached its input limit.");
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [drain]);

  function start(startedAt: number) {
    const prompt = offer.current;
    if (!prompt || currentPhase.current !== "ready" || busy.current)
      return false;
    offer.current = null;
    setPrepared(null);
    setResult(null);
    setClaimStatus("");
    setError("");
    const race: Active = {
      serverStart: startedAt,
      deadline: startedAt + 120000,
      edits: [],
      batches: [],
      sequence: 0,
      draining: null,
    };
    active.current = race;
    move("running");
    race.accepted = (async () => {
      const body = { requestId: prompt.requestId, ticket: prompt.ticket };
      let response: StartResponse;
      try {
        response = await request<StartResponse>("start", body);
      } catch (err) {
        if (err instanceof RequestError && err.status < 500) throw err;
        response = await request<StartResponse>("start", body);
      }
      if (response.attempt.passage !== prompt.passage)
        throw new Error("passage mismatch");
      race.serverStart =
        performance.now() +
        Date.parse(response.attempt.starts_at) -
        response.serverNow;
      race.deadline =
        startedAt +
        Date.parse(response.attempt.deadline_at) -
        Date.parse(response.attempt.starts_at);
      if (response.state) {
        applyState(response.state);
        setStale(false);
      } else void refresh();
      return response.attempt;
    })();
    void race.accepted.catch((err) => {
      if (active.current === race) {
        setError(message(err));
        move("finish-error");
      }
    });
    window.setTimeout(() => {
      if (active.current !== race || currentPhase.current !== "running") return;
      move("verifying");
      void race
        .accepted!.then((attempt) =>
          request<FinishResponse>("abandon", { attemptId: attempt.attempt_id }),
        )
        .then((answer) => {
          if (active.current !== race) return;
          setResult(answer.result);
          if (answer.state) applyState(answer.state);
          move("finished");
        })
        .catch((err) => {
          if (active.current !== race) return;
          setError(message(err));
          move("finish-error");
        });
    }, 120000);
    return true;
  }

  async function restart() {
    if (busy.current) return;
    busy.current = true;
    const race = active.current;
    const previous = currentPhase.current;
    active.current = null;
    move("preparing");
    try {
      if (race && previous !== "finished") {
        const attempt = await race.accepted!.catch(() => null);
        if (attempt) {
          const answer = await request<FinishResponse>("abandon", {
            attemptId: attempt.attempt_id,
          });
          if (answer.state) applyState(answer.state);
        }
      }
    } catch (err) {
      setError(message(err));
    } finally {
      setResult(null);
      setClaimStatus("");
      move("ready");
      busy.current = false;
      void prepare();
    }
  }

  function record(edit: TypingEdit) {
    const race = active.current;
    if (
      !race ||
      currentPhase.current !== "running" ||
      performance.now() >= race.deadline
    )
      return false;
    if (
      edit.insert.length > 4 ||
      (race.sequence >= 32 && race.edits.length === 0)
    ) {
      setError("Only typed characters and corrections are accepted.");
      return false;
    }
    race.edits.push(edit);
    setError("");
    if (race.edits.length >= 32) {
      try {
        seal(race);
        void drain(race).catch(() => setStale(true));
      } catch {
        return false;
      }
    }
    return true;
  }

  async function finish() {
    const race = active.current;
    if (!race || busy.current) return;
    busy.current = true;
    move("verifying");
    setError("");
    try {
      const attempt = await race.accepted!;
      seal(race);
      try {
        await drain(race);
      } catch (err) {
        if (
          !(err instanceof RequestError) ||
          ![400, 409, 422].includes(err.status)
        )
          throw err;
        const answer = await request<FinishResponse>("abandon", {
          attemptId: attempt.attempt_id,
        });
        setResult(answer.result);
        if (answer.state) applyState(answer.state);
        move("finished");
        return;
      }
      // A batch may have been queued while the first flush was resolving.
      if (race.batches.length) await drain(race);
      let answer: FinishResponse;
      try {
        answer = await request<FinishResponse>("finish", {
          attemptId: attempt.attempt_id,
        });
      } catch (err) {
        if (!(err instanceof RequestError) || ![409, 422].includes(err.status))
          throw err;
        answer = await request<FinishResponse>("abandon", {
          attemptId: attempt.attempt_id,
        });
      }
      if (active.current !== race) return;
      setResult(answer.result);
      if (answer.state) {
        applyState(answer.state);
        setStale(false);
      } else void refresh();
      move("finished");
    } catch (err) {
      setError(message(err));
      move("finish-error");
    } finally {
      busy.current = false;
    }
  }

  async function claim(initials: string) {
    const race = active.current;
    if (!race || busy.current) return;
    busy.current = true;
    try {
      const attempt = await race.accepted!;
      const answer = await request<ClaimResponse>("claim", {
        attemptId: attempt.attempt_id,
        initials,
      });
      setClaimStatus(
        answer.claim === "claimed"
          ? "Added to the leaderboard."
          : "This score no longer qualifies for the leaderboard.",
      );
      if (answer.state) applyState(answer.state);
      else void refresh();
    } catch (err) {
      setError(message(err));
    } finally {
      busy.current = false;
    }
  }

  return {
    live,
    stale,
    phase,
    error,
    result,
    claimStatus,
    prepared,
    start,
    restart,
    record,
    finish,
    claim,
    refresh,
  };
}
