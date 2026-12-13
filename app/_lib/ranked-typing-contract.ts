export type LiveTypingState = {
  available: boolean;
  observedAt: number;
  attempts: number;
  wins: number;
  losses: number;
  pending: number;
  winRate: number;
  month: string;
  entries: { initials: string; wpm: number; accuracy: number }[];
};

export type RankedAttempt = {
  attempt_id: string;
  rule_version: number;
  passage_id: string;
  passage: string;
  starts_at: string;
  deadline_at: string;
  expires_at: string;
  status: "pending" | "won" | "lost";
};

export type RankedResult = {
  status: "pending" | "won" | "lost";
  reason: string | null;
  elapsed_ms: number | null;
  credited_characters: number | null;
  correct_keys: number | null;
  total_keys: number | null;
  qualifies: boolean;
};

export type TypingEdit = {
  elapsedMs: number;
  offset: number;
  deleteCount: number;
  insert: string;
};

// One normalized edit describes the changed portion, not the whole passage.
export function typingEdit(
  previous: string,
  next: string,
  elapsedMs: number,
): TypingEdit {
  let offset = 0;
  while (offset < previous.length && previous[offset] === next[offset])
    offset++;
  let end = previous.length;
  let nextEnd = next.length;
  while (
    end > offset &&
    nextEnd > offset &&
    previous[end - 1] === next[nextEnd - 1]
  ) {
    end--;
    nextEnd--;
  }
  return {
    elapsedMs,
    offset,
    deleteCount: end - offset,
    insert: next.slice(offset, nextEnd),
  };
}
