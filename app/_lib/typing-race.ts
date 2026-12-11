export const ghostWpm = 100;
export const winWpm = 101;
export const charactersPerWord = 5;

const passages = [
  "some mornings the city feels like a different place before the shops open and the buses arrive the light moves across the empty street and settles on the quiet windows",
  "we took the long way home through the park where the grass was still wet and small birds crossed the path just ahead of us on their way toward shelter",
  "the last train left the station just as the rain began so we waited under the lights and watched the drops collect in small pools along the edge of town",
  "when the power came back the clock on the stove started blinking again and everyone in the house went right back to whatever they were doing before the lights faded",
  "from the bridge you could see small boats turn into the wind and a line of people waiting on the shore for the first clear view of the rising sun",
  "by the time we reached the end of the trail the sky had cleared and the lake was still enough to hold the shape of every tree on the shore",
];

export function makePassage(index: number) {
  const text = passages[index];
  return { text, words: text.split(" ") };
}

export function choosePassage(previous: number) {
  const next = Math.floor(Math.random() * (passages.length - 1));
  return next < previous ? next : next + 1;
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
