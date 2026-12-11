import {
  countCreditedCharacters,
  countNewKeystrokes,
  isPassageComplete,
  normalizeTypingInput,
} from "./typing-race";

type RankedEdit = {
  elapsedMs: number;
  offset: number;
  deleteCount: number;
  insert: string;
};

type ReceivedBatch = {
  sequence: number;
  receivedAtMs: number;
  edits: RankedEdit[];
};

type AttemptWindow = {
  passage: string;
  startsAtMs: number;
  deadlineAtMs: number;
  expiresAtMs: number;
};

// Call with the assigned passage and receipt times loaded from server records.
export function replayRankedTyping(
  attempt: AttemptWindow,
  batches: ReceivedBatch[],
) {
  if (batches.length === 0 || batches.length > 32) return null;

  const words = attempt.passage.split(" ");
  const graceMs = attempt.expiresAtMs - attempt.deadlineAtMs;
  let text = "";
  let elapsedMs = 0;
  let receivedAtMs = attempt.startsAtMs;
  let totalKeys = 0;
  let correctKeys = 0;
  let complete = false;

  for (const [index, batch] of batches.entries()) {
    if (
      batch.sequence !== index + 1 ||
      !Number.isFinite(batch.receivedAtMs) ||
      batch.receivedAtMs < receivedAtMs ||
      batch.receivedAtMs > attempt.expiresAtMs ||
      batch.edits.length === 0 ||
      batch.edits.length > 64
    ) {
      return null;
    }
    receivedAtMs = batch.receivedAtMs;

    for (const edit of batch.edits) {
      const editedAtMs = attempt.startsAtMs + edit.elapsedMs;
      if (
        complete ||
        !Number.isSafeInteger(edit.elapsedMs) ||
        edit.elapsedMs < elapsedMs ||
        editedAtMs > attempt.deadlineAtMs ||
        editedAtMs > receivedAtMs ||
        !Number.isSafeInteger(edit.offset) ||
        !Number.isSafeInteger(edit.deleteCount) ||
        edit.offset < 0 ||
        edit.offset > text.length ||
        edit.deleteCount < 0 ||
        edit.offset + edit.deleteCount > text.length ||
        edit.insert.length > 4 ||
        !/^[a-z ]*$/.test(edit.insert)
      ) {
        return null;
      }

      const next = normalizeTypingInput(
        text.slice(0, edit.offset) +
          edit.insert +
          text.slice(edit.offset + edit.deleteCount),
      );
      if (next.length > 400 || next === text) return null;

      const typed = next.split(" ");
      if (
        typed.length > words.length &&
        (typed.length !== words.length + 1 || typed.at(-1) !== "")
      ) {
        return null;
      }

      const keys = countNewKeystrokes(text, next, words);
      totalKeys += keys.total;
      correctKeys += keys.correct;
      elapsedMs = edit.elapsedMs;
      complete = isPassageComplete(words, typed);
      text = next;
    }

    // Earlier keystrokes can wait in the buffer for the batch to flush.
    if (receivedAtMs - (attempt.startsAtMs + elapsedMs) > graceMs) return null;
  }

  if (!complete || elapsedMs <= 0 || totalKeys === 0) return null;
  return {
    elapsedMs,
    creditedCharacters: countCreditedCharacters(words, text.split(" ")),
    correctKeys,
    totalKeys,
  };
}

// The replay snapshot is loaded by the trusted server, never supplied by the browser.
export type RankedReplaySnapshot = {
  passage: string;
  starts_at: string;
  deadline_at: string;
  expires_at: string;
  status: string;
  last_sequence: number;
  batches: ReceivedBatch[];
};

export function verifyReplaySnapshot(snapshot: RankedReplaySnapshot) {
  const startsAtMs = Date.parse(snapshot.starts_at);
  const deadlineAtMs = Date.parse(snapshot.deadline_at);
  const expiresAtMs = Date.parse(snapshot.expires_at);
  if (
    snapshot.status !== "pending" ||
    snapshot.last_sequence !== snapshot.batches.length ||
    ![startsAtMs, deadlineAtMs, expiresAtMs].every(Number.isFinite) ||
    startsAtMs >= deadlineAtMs ||
    deadlineAtMs > expiresAtMs
  ) {
    return null;
  }

  const score = replayRankedTyping(
    { passage: snapshot.passage, startsAtMs, deadlineAtMs, expiresAtMs },
    snapshot.batches,
  );
  return score ? { lastSequence: snapshot.last_sequence, ...score } : null;
}
