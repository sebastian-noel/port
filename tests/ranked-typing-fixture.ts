import type { Page } from "@playwright/test";
import { typingPassages } from "../app/_content/typing-passages";
import type {
  LiveTypingState,
  RankedAttempt,
  RankedResult,
  TypingEdit,
} from "../app/_lib/ranked-typing-contract";
import {
  countCreditedCharacters,
  countNewKeystrokes,
  meetsTypingWin,
} from "../app/_lib/typing-race";

export async function mockRankedTyping(
  page: Page,
  options: {
    available?: boolean;
    startDelayMs?: number;
    finishDelayMs?: number;
  } = {},
) {
  const state: LiveTypingState = {
    available: options.available ?? true,
    observedAt: Date.now(),
    attempts: 0,
    wins: 0,
    losses: 0,
    pending: 0,
    winRate: 0,
    month: "2026-12",
    entries: [],
  };
  const passages = Object.entries(typingPassages);
  let active: RankedAttempt | null = null;
  let result: RankedResult | null = null;
  let edits: TypingEdit[] = [];
  let sequence = 0;
  let preparedIndex = 0;
  const offers = new Map<string, [string, string]>();
  const requests = new Map<string, RankedAttempt>();
  await page.route("**/api/typing/*", async (route) => {
    state.observedAt = Date.now();
    const action = route.request().url().split("/").at(-1);
    const body = route.request().postDataJSON() ?? {};
    const reply = (json: unknown, status = 200) =>
      route.fulfill({ status, json });
    if (action === "state") return reply(state);
    if (action === "prepare") {
      const requestId = crypto.randomUUID();
      const [id, passage] = passages[preparedIndex++ % passages.length];
      offers.set(requestId, [id, passage]);
      return reply({ requestId, ticket: requestId, passage });
    }
    if (action === "start") {
      if (!state.available)
        return reply({ error: "ranked_starts_paused" }, 503);
      const now = Date.now();
      const existing = requests.get(body.requestId);
      if (existing) return reply({ attempt: existing, serverNow: now, state });
      if (state.pending) {
        state.pending--;
        state.losses++;
      }
      const [passageId, passage] = offers.get(body.requestId)!;
      const start = now;
      active = {
        attempt_id: crypto.randomUUID(),
        rule_version: 3,
        passage_id: passageId,
        passage,
        starts_at: new Date(start).toISOString(),
        deadline_at: new Date(start + 120000).toISOString(),
        expires_at: new Date(start + 135000).toISOString(),
        status: "pending",
      };
      requests.set(body.requestId, active);
      edits = [];
      sequence = 0;
      result = null;
      state.attempts++;
      state.pending++;
      state.winRate = (100 * state.wins) / state.attempts;
      if (options.startDelayMs)
        await new Promise((resolve) =>
          setTimeout(resolve, options.startDelayMs),
        );
      return reply({ attempt: active, serverNow: Date.now(), state });
    }
    if (!active || body.attemptId !== active.attempt_id)
      return reply({ error: "attempt_not_found" }, 404);
    if (action === "batch") {
      if (body.sequence === sequence + 1) {
        edits.push(...body.edits);
        sequence++;
      }
      return reply({ receipt: new Date().toISOString() });
    }
    if (action === "finish" || action === "abandon") {
      if (!result) {
        let text = "",
          total = 0,
          correct = 0;
        for (const edit of edits) {
          const next =
            text.slice(0, edit.offset) +
            edit.insert +
            text.slice(edit.offset + edit.deleteCount);
          const keys = countNewKeystrokes(
            text,
            next,
            active.passage.split(" "),
          );
          total += keys.total;
          correct += keys.correct;
          text = next;
        }
        const elapsed = Math.max(1, edits.at(-1)?.elapsedMs ?? 0);
        const credit = countCreditedCharacters(
          active.passage.split(" "),
          text.split(" "),
        );
        const won =
          action === "finish" &&
          meetsTypingWin(credit, elapsed, correct, total);
        result = {
          status: won ? "won" : "lost",
          reason: action === "finish" ? "completed" : "abandoned",
          elapsed_ms: elapsed,
          credited_characters: credit,
          correct_keys: correct,
          total_keys: total,
          qualifies: won,
        };
        state.pending--;
        if (won) state.wins++;
        else state.losses++;
        state.winRate = (100 * state.wins) / state.attempts;
      }
      if (action === "finish" && options.finishDelayMs)
        await new Promise((resolve) =>
          setTimeout(resolve, options.finishDelayMs),
        );
      return reply({ result, state });
    }
    if (action === "claim" && result?.status === "won") {
      if (!state.entries.length)
        state.entries.push({
          initials: body.initials,
          wpm: (result.credited_characters! * 12000) / result.elapsed_ms!,
          accuracy: (result.correct_keys! * 100) / result.total_keys!,
        });
      return reply({ claim: "claimed", state });
    }
    return reply({ error: "invalid_request" }, 400);
  });
  return state;
}
