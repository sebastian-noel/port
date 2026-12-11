import { typingPassages } from "../_content/typing-passages";

export const ghostWpm = 100;
export const winWpm = 101;
export const charactersPerWord = 5;

export type PassageId = keyof typeof typingPassages;
export const initialPassage: PassageId = "permanence-demo";
const passageIds = Object.keys(typingPassages) as PassageId[];

export function makePassage(id: PassageId) {
  const text = typingPassages[id];
  return { text, words: text.split(" ") };
}

export function choosePassage(previous: PassageId) {
  const previousIndex = passageIds.indexOf(previous);
  const next = Math.floor(Math.random() * (passageIds.length - 1));
  return passageIds[next < previousIndex ? next : next + 1];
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

export function scoreWpm(target: string[], typed: string[], elapsedMs: number) {
  const correctCharacters = target.reduce((total, word, index) => {
    if (typed[index] !== word) return total;
    return total + word.length + Number(index < target.length - 1);
  }, 0);

  return (
    (correctCharacters * 60_000) / charactersPerWord / Math.max(1, elapsedMs)
  );
}
