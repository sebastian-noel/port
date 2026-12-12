import { typingPassages } from "../_content/typing-passages";

export const ghostWpm = 100;
export const winWpm = 100;
export const winAccuracy = 85;
export const charactersPerWord = 5;

export type PassageId = keyof typeof typingPassages;
export const initialPassage: PassageId = "permanence-demo";
const passageIds = Object.keys(typingPassages) as PassageId[];

export function makePassage(id: PassageId) {
  return makePassageFromText(typingPassages[id]);
}

export function makePassageFromText(text: string) {
  const words = text.split(" ");
  let breaks = [1, 2];
  let widest = text.length;

  // Choose the two word boundaries that minimize the width of the longest line.
  for (let first = 1; first < words.length - 1; first++) {
    for (let second = first + 1; second < words.length; second++) {
      const width = Math.max(
        words.slice(0, first).join(" ").length,
        words.slice(first, second).join(" ").length,
        words.slice(second).join(" ").length,
      );
      if (width < widest) {
        widest = width;
        breaks = [first, second];
      }
    }
  }

  const [first, second] = breaks;
  return {
    text,
    words,
    widest,
    lines: [
      { start: 0, words: words.slice(0, first) },
      { start: first, words: words.slice(first, second) },
      { start: second, words: words.slice(second) },
    ],
  };
}

export function shufflePassages(previous?: PassageId) {
  const order = [...passageIds];
  for (let index = order.length - 1; index > 0; index--) {
    const selected = Math.floor(Math.random() * (index + 1));
    [order[index], order[selected]] = [order[selected], order[index]];
  }

  if (order.length > 1 && order[0] === previous) {
    const selected = 1 + Math.floor(Math.random() * (order.length - 1));
    [order[0], order[selected]] = [order[selected], order[0]];
  }
  return order;
}

export function countNewKeystrokes(
  previous: string,
  current: string,
  words: string[],
) {
  let start = 0;
  while (start < previous.length && previous[start] === current[start]) {
    start++;
  }

  let previousEnd = previous.length;
  let end = current.length;
  while (
    previousEnd > start &&
    end > start &&
    previous[previousEnd - 1] === current[end - 1]
  ) {
    previousEnd--;
    end--;
  }

  const prefix = current.slice(0, start).split(" ");
  let wordIndex = prefix.length - 1;
  let letterIndex = prefix[wordIndex].length;
  let word = prefix[wordIndex];
  let correct = 0;

  for (const letter of current.slice(start, end)) {
    if (letter === " ") {
      if (word === words[wordIndex]) correct++;
      wordIndex++;
      letterIndex = 0;
      word = "";
    } else {
      if (letter === words[wordIndex]?.[letterIndex]) correct++;
      letterIndex++;
      word += letter;
    }
  }

  return { total: end - start, correct };
}

export function normalizeTypingInput(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z ]/g, "")
    .replace(/ {2,}/g, " ")
    .trimStart();
}

export function isPassageComplete(target: string[], typed: string[]) {
  const last = target.length - 1;
  return (
    typed.length > target.length ||
    (typed.length === target.length && typed[last] === target[last])
  );
}

export function countCreditedCharacters(target: string[], typed: string[]) {
  return target.reduce((total, word, index) => {
    if (typed[index] !== word) return total;
    return total + word.length + Number(index < target.length - 1);
  }, 0);
}

export function scoreWpm(target: string[], typed: string[], elapsedMs: number) {
  return (
    (countCreditedCharacters(target, typed) * 60_000) /
    charactersPerWord /
    Math.max(1, elapsedMs)
  );
}

// Compare without display rounding; the database uses these same integer ratios.
export function meetsTypingWin(
  credit: number,
  elapsedMs: number,
  correct: number,
  total: number,
) {
  return (
    elapsedMs > 0 &&
    total > 0 &&
    credit * 12000 >= winWpm * elapsedMs &&
    correct * 100 >= winAccuracy * total
  );
}

// Submitted incorrect words earn no WPM credit, including their separator.
export function lostWordCredit(
  target: string[],
  typed: string[],
  finished = false,
) {
  const submitted = finished ? target.length : typed.length - 1;
  return target.reduce(
    (lost, word, index) =>
      index < submitted && typed[index] !== word
        ? lost + word.length + Number(index < target.length - 1)
        : lost,
    0,
  );
}
