import { expect, test } from "@playwright/test";
import { replayRankedTyping } from "../app/_lib/ranked-typing-replay";

const attempt = {
  passage: "some mornings",
  startsAtMs: 3000,
  deadlineAtMs: 123000,
  expiresAtMs: 138000,
};
const first = {
  sequence: 1,
  receivedAtMs: 4000,
  edits: [
    { elapsedMs: 400, offset: 0, deleteCount: 0, insert: "somx" },
    { elapsedMs: 800, offset: 3, deleteCount: 1, insert: "e " },
  ],
};
const second = {
  sequence: 2,
  receivedAtMs: 5200,
  edits: [
    { elapsedMs: 1400, offset: 5, deleteCount: 0, insert: "morn" },
    { elapsedMs: 2000, offset: 9, deleteCount: 0, insert: "ings" },
  ],
};

test("ranked scoring replays corrections and derives both speed credit and accuracy", () => {
  expect(replayRankedTyping(attempt, [first, second])).toEqual({
    elapsedMs: 2000,
    creditedCharacters: 13,
    correctKeys: 13,
    totalKeys: 14,
  });
});

test("ranked scoring rejects incomplete, duplicate, out-of-order, and oversized input", () => {
  expect(replayRankedTyping(attempt, [first])).toBeNull();
  expect(replayRankedTyping(attempt, [first, first, second])).toBeNull();
  expect(replayRankedTyping(attempt, [second, first])).toBeNull();
  expect(
    replayRankedTyping(attempt, [
      {
        ...first,
        edits: [
          {
            elapsedMs: 800,
            offset: 0,
            deleteCount: 0,
            insert: "some mornings",
          },
        ],
      },
    ]),
  ).toBeNull();
});

test("ranked scoring rejects future edits and completion outside delivery grace", () => {
  expect(
    replayRankedTyping(attempt, [first, { ...second, receivedAtMs: 4900 }]),
  ).toBeNull();
  expect(
    replayRankedTyping(attempt, [first, { ...second, receivedAtMs: 20001 }]),
  ).toBeNull();
});
