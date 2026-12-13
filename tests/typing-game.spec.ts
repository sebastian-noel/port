import { expect, test, type Locator } from "@playwright/test";
import { typingPassages } from "../app/_content/typing-passages";
import { mockRankedTyping } from "./ranked-typing-fixture";
import {
  scoreWpm,
  winWpm,
  meetsTypingWin,
  lostWordCredit,
} from "../app/_lib/typing-race";

test.beforeEach(async ({ page }) => {
  await mockRankedTyping(page);
  // A fixed random input gives stable fixtures; the reload test varies it.
  await page.addInitScript(() => {
    const selection = Number(
      sessionStorage.getItem("typing-test-random") ?? "0.999999",
    );
    Math.random = () => selection;
  });
});

async function startRanked(input: Locator) {
  await expect(input).toBeEditable();
  await input.click();
}

async function replaceTyped(input: Locator, text: string) {
  const previous = await input.inputValue();
  let prefix = 0;
  while (prefix < previous.length && previous[prefix] === text[prefix])
    prefix++;
  if (prefix < previous.length) await input.fill(previous.slice(0, prefix));
  for (let end = prefix; end < text.length; end += 4) {
    await input.fill(text.slice(0, end + 4));
  }
}

test("every portfolio passage has at most twenty five lowercase words and no digits or punctuation", () => {
  for (const [id, passage] of Object.entries(typingPassages)) {
    expect(passage, id).toMatch(/^[a-z]+(?: [a-z]+){0,24}$/);
  }
  expect(new Set(Object.values(typingPassages)).size).toBe(
    Object.keys(typingPassages).length,
  );
});

test("only correctly completed words earn WPM and 100 WPM and 85 percent accuracy are the win boundaries", () => {
  const words = ["some", "mornings"];
  expect(scoreWpm(words, ["some", "mornin"], 1000)).toBe(60);
  expect(scoreWpm(words, ["somex", "mornings"], 1000)).toBe(96);
  expect(lostWordCredit(words, ["somex"])).toBe(0);
  expect(lostWordCredit(words, ["somex", ""])).toBe(5);
  expect(lostWordCredit(words, ["some", ""])).toBe(0);
  expect(lostWordCredit(words, ["some", "morning"], true)).toBe(8);
  expect(lostWordCredit(words, ["somex", "mornings"], true)).toBe(13 - 8);
  const elapsedAt = (wpm: number) => (13 * 12_000) / wpm;
  expect(scoreWpm(words, words, elapsedAt(99.99))).toBeLessThan(winWpm);
  expect(meetsTypingWin(100, 12000, 85, 100)).toBe(true);
  expect(meetsTypingWin(100, 12001, 85, 100)).toBe(false);
  expect(meetsTypingWin(100, 12000, 849, 1000)).toBe(false);
  expect(meetsTypingWin(100, 10000, 84, 100)).toBe(false);
  expect(scoreWpm(words, words, elapsedAt(winWpm))).toBe(winWpm);
});

test("space advances an unfinished word, the ghost interpolates, and Tab then Enter restarts", async ({
  page,
}, testInfo) => {
  await page.clock.install({ time: new Date("2026-12-10T12:00:00Z") });
  await page.goto("/#typing-game");
  const game = page.getByRole("region", { name: "Speed Type Test" });
  const input = game.getByRole("textbox", { name: "Type the passage" });
  await expect(input).toBeEditable();
  const leaderboard = game.getByRole("complementary", { name: "Leaderboard" });
  await expect(leaderboard).toContainText("No verified wins yet.");
  const keyboard = game.locator("[data-race-keyboard]");
  await expect(keyboard).toBeVisible();
  await expect(
    game.getByText("Can you beat me in a typing speed test?"),
  ).toBeVisible();
  await expect(game.getByText("100 WPM pace caret")).toBeVisible();
  await expect(game.getByText(/tab \+ enter/i)).toBeVisible();
  await expect(keyboard.locator("[data-code]")).toHaveCount(34);
  // Read all positions in one frame while the browser settles the anchor scroll.
  const { fieldBox, sidebarBox, keyboardBox, gameBox } = await game.evaluate(
    (section) => ({
      fieldBox: section.querySelector("input")!.getBoundingClientRect(),
      sidebarBox: section
        .querySelector("aside[aria-labelledby=game-leaderboard]")!
        .getBoundingClientRect(),
      keyboardBox: section
        .querySelector("[data-race-keyboard]")!
        .getBoundingClientRect(),
      gameBox: section.getBoundingClientRect(),
    }),
  );
  const center = gameBox.x + gameBox.width / 2;
  expect(fieldBox.x + fieldBox.width / 2).toBeCloseTo(center, 0);
  expect(keyboardBox.x + keyboardBox.width / 2).toBeCloseTo(center, 0);
  expect(sidebarBox.x).toBeGreaterThan(fieldBox.x + fieldBox.width);
  expect(keyboardBox.y).toBeGreaterThan(fieldBox.y + fieldBox.height);
  await game.screenshot({ path: testInfo.outputPath("typing-desktop.png") });
  await page.clock.pauseAt(new Date("2026-12-10T12:01:00Z"));

  const words = game.locator("[data-race-word]");
  const prompt = game.locator("#game-passage");
  const firstWord = (await words.first().textContent())!;
  const opening = (await prompt.textContent())!;
  await expect(words).toHaveCount(opening.split(" ").length);
  const start = game.getByText("Start typing", { exact: true });
  expect((await start.boundingBox())!.y).toBeLessThan(
    (await input.boundingBox())!.y,
  );
  const field = input.locator("..");
  await expect(field).toHaveCSS("outline-color", "rgba(0, 0, 0, 0)");
  await input.click();
  await expect(input).toBeEditable();
  await expect(input).toBeFocused();
  await expect(field).toHaveCSS("outline-style", "solid");
  const ghost = game.locator("[data-race-ghost]");
  await expect(ghost).toBeHidden();
  await input.pressSequentially(firstWord[0]);
  await expect(ghost).toBeVisible();
  const initialGhost = await ghost.evaluate(
    (el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m41,
  );
  await page.clock.runFor(32);
  expect(
    await ghost.evaluate(
      (el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m41,
    ),
  ).toBeGreaterThan(initialGhost);
  await input.press("Backspace");
  await input.press("Space");
  await expect(input).toHaveValue("");
  await page.keyboard.down(firstWord[0]);
  const firstKey = keyboard.locator(
    `[data-code="Key${firstWord[0].toUpperCase()}"]`,
  );
  await expect(firstKey).toHaveAttribute("data-pressed", "");
  await page.keyboard.up(firstWord[0]);
  await expect(firstKey).not.toHaveAttribute("data-pressed", "");
  await input.pressSequentially(`${firstWord[1]}  `);
  const jumped = await ghost.evaluate(
    (el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m41,
  );
  const firstWordWidth = await words
    .first()
    .evaluate((el) => el.getBoundingClientRect().width);
  expect(jumped).toBeGreaterThanOrEqual(firstWordWidth);
  await expect(input).toHaveValue(`${firstWord.slice(0, 2)} `);
  await expect(words.nth(1)).toHaveAttribute("data-active", "true");
  await expect(words.first().locator('[data-state="missed"]')).toHaveCount(
    firstWord.length - 2,
  );

  await expect(ghost).toHaveCSS("width", "2px");
  expect((await ghost.boundingBox())!.height).toBeGreaterThan(12);
  await page.clock.runFor(32);
  const first = await ghost.evaluate(
    (element) => new DOMMatrixReadOnly(getComputedStyle(element).transform).m41,
  );
  await page.clock.runFor(32);
  const second = await ghost.evaluate(
    (element) => new DOMMatrixReadOnly(getComputedStyle(element).transform).m41,
  );
  const letterWidth = await words
    .first()
    .locator("[data-race-letter]")
    .first()
    .evaluate((element) => element.getBoundingClientRect().width);
  expect(second - first).toBeGreaterThan(0);
  expect(second - first).toBeLessThan(letterWidth);

  await input.press("Backspace");
  await expect(words.first()).toHaveAttribute("data-active", "true");
  await page.keyboard.press("Tab");
  await expect(game.getByRole("button", { name: "Restart" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(input).toBeEditable();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  await expect(prompt).not.toHaveText(opening);
  // Restart assigns a different passage and remounts its track. The ghost must
  // advance without a typo or any input to trigger a second layout effect.
  await expect(ghost).toBeHidden();
  await input.pressSequentially("x");
  await expect(ghost).toBeVisible();
  const restartGhost = await ghost.evaluate(
    (el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m41,
  );
  await page.clock.runFor(64);
  expect(
    await ghost.evaluate(
      (el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m41,
    ),
  ).toBeGreaterThan(restartGhost);
  await expect(game.getByLabel("Global typing statistics")).toContainText(
    "2Global attempts",
  );
});

test("desktop race state changes keep the field, keyboard and section anchored", async ({
  page,
}, testInfo) => {
  await page.clock.install({ time: new Date("2026-12-10T12:00:00Z") });
  await page.goto("/#typing-game");

  const game = page.getByRole("region", { name: "Speed Type Test" });
  const input = game.getByRole("textbox", { name: "Type the passage" });
  await expect(input).toBeEditable();
  await page.clock.pauseAt(new Date("2026-12-10T12:01:00Z"));
  const geometry = () =>
    game.evaluate((section) => {
      const base = section.getBoundingClientRect();
      const position = (selector: string) => {
        const box = section.querySelector(selector)!.getBoundingClientRect();
        return [box.x - base.x, box.y - base.y, box.width, box.height].map(
          Math.round,
        );
      };
      return {
        field: position("[data-race-window]"),
        keyboard: position("[data-race-keyboard]"),
        sectionHeight: Math.round(base.height),
      };
    });
  const idle = await geometry();
  const restartButton = game.getByRole("button", { name: "Restart" });
  const actionPosition = await restartButton.boundingBox();
  await startRanked(input);
  const passage = (await game.locator("#game-passage").textContent())!;
  await replaceTyped(input, passage[0]);
  await expect(game.getByLabel("Global typing statistics")).toContainText(
    "1Global attempts",
  );
  expect(await geometry()).toEqual(idle);
  await page.clock.fastForward(passage.length * 150);
  await replaceTyped(input, passage);

  const result = game.getByRole("status");
  await expect(result.getByText("WPM", { exact: true })).toBeVisible();
  await expect(result.getByText("Accuracy", { exact: true })).toBeVisible();
  await expect(result).toContainText("Race lost");
  const retry = game.getByRole("button", { name: "Try again" });
  await expect(retry).toHaveCount(1);
  await expect(retry).toBeFocused();
  const field = (await input.boundingBox())!;
  const center = field.x + field.width / 2;
  const resultBox = (await result.boundingBox())!;
  const retryBox = (await retry.boundingBox())!;
  expect(resultBox.x + resultBox.width / 2).toBeCloseTo(center, 0);
  expect(resultBox.y).toBeGreaterThanOrEqual(field.y);
  expect(resultBox.y + resultBox.height).toBeLessThanOrEqual(
    field.y + field.height,
  );
  expect(retryBox.y + retryBox.height).toBeLessThan(field.y);
  expect(retryBox.x + retryBox.width).toBeCloseTo(
    actionPosition!.x + actionPosition!.width,
    0,
  );
  expect(await geometry()).toEqual(idle);
  await page.clock.resume();
  await game.screenshot({
    path: testInfo.outputPath("typing-desktop-result.png"),
  });
});

test("a phone viewport can finish and retry a race with the native input", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 690 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install({ time: new Date("2026-12-10T12:00:00Z") });
  await page.goto("/#typing-game");

  const game = page.getByRole("region", { name: "Speed Type Test" });
  await expect(game.locator("[data-race-keyboard]")).toBeHidden();
  await expect(game.getByText(/tab \+ enter/i)).toBeHidden();
  const leaderboard = game.getByRole("complementary", { name: "Leaderboard" });
  const input = game.getByRole("textbox", { name: "Type the passage" });
  await expect(input).toBeEditable();
  await page.clock.pauseAt(new Date("2026-12-10T12:01:00Z"));
  const phoneGeometry = () =>
    game.evaluate((section) => {
      const base = section.getBoundingClientRect();
      const field = section
        .querySelector("[data-race-window]")!
        .getBoundingClientRect();
      return [field.y - base.y, field.height, base.height].map(Math.round);
    });
  const idlePhone = await phoneGeometry();
  const fieldBox = (await input.boundingBox())!;
  const sidebarBox = (await leaderboard.boundingBox())!;
  expect(sidebarBox.y).toBeGreaterThan(fieldBox.y + fieldBox.height);
  const words = game.locator("[data-race-word]");
  const passage = (await words.allTextContents()).join(" ");
  await startRanked(input);
  await expect(input).toBeFocused();
  await replaceTyped(input, passage[0]);
  await expect(game.getByLabel("Global typing statistics")).toContainText(
    "1Global attempts",
  );
  await page.clock.fastForward(passage.length * 110);
  const lastSpace = passage.lastIndexOf(" ");
  await replaceTyped(input, passage.slice(0, lastSpace + 1));
  await expect(words.last()).toBeInViewport();
  await replaceTyped(input, passage);
  await expect(game.getByRole("status")).toContainText("You won");
  await expect(game.locator("[data-win-celebration]")).toBeHidden();
  await expect(
    game.getByRole("status").getByText("100%", { exact: true }),
  ).toBeVisible();
  expect(await phoneGeometry()).toEqual(idlePhone);
  const retry = game.getByRole("button", { name: "Try again" });
  await expect(retry).toBeFocused();
  await page.clock.resume();
  await game.screenshot({
    path: testInfo.outputPath("typing-phone-result.png"),
  });
  await retry.click();
  await expect(input).toBeEditable();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  expect(
    await game.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
});

test("all passages use readable wrapping on a narrow phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/#typing-game");
  const game = page.getByRole("region", { name: "Speed Type Test" });
  const input = game.getByRole("textbox", { name: "Type the passage" });
  await expect(input).toBeEditable();
  const viewport = game.locator("[data-race-window]");
  await startRanked(input);
  const passages = Object.values(typingPassages);
  for (const passage of passages) {
    await expect(game.locator("#game-passage")).toHaveText(passage);
    const fit = await viewport.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      const boxes = Array.from(
        element.querySelectorAll("[data-race-word]"),
        (word) => word.getBoundingClientRect(),
      );
      const rows = new Set(boxes.map((box) => box.top));
      return {
        rows: rows.size,
        bottomOverflow: Math.max(
          ...boxes.map((box) => box.bottom - bounds.bottom),
        ),
        rightOverflow: Math.max(
          ...boxes.map((box) => box.right - bounds.right),
        ),
      };
    });
    expect(fit.rows, passage).toBeGreaterThan(3);
    expect(fit.bottomOverflow, passage).toBeGreaterThan(0);
    expect(
      await viewport.evaluate((element) =>
        parseFloat(getComputedStyle(element).fontSize),
      ),
    ).toBeGreaterThanOrEqual(19);
    expect(fit.rightOverflow, passage).toBeLessThanOrEqual(1);
    if (passage === passages.at(-1)) break;
    await replaceTyped(input, passage[0]);
    await game.getByRole("button", { name: "Restart" }).click();
    await expect(input).toBeEditable();
  }
});

test("mistyped letters preserve the target and extra letters disappear on correction", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#typing-game");
  const game = page.getByRole("region", { name: "Speed Type Test" });
  const input = game.getByRole("textbox", { name: "Type the passage" });
  await expect(input).toBeEditable();
  const first = game.locator("[data-race-word]").first();
  const target = (await first.textContent())!;
  await startRanked(input);
  await replaceTyped(input, "z" + target.slice(1));
  await expect(
    first.locator('[data-race-letter][data-state="incorrect"]'),
  ).toHaveText(target[0]);
  await replaceTyped(input, target);
  await input.pressSequentially("xx");
  const extra = first.locator("[data-race-extra]");
  await expect(extra).toHaveCount(2);
  await expect(
    first.locator('[data-race-letter][data-state="correct"]'),
  ).toHaveCount(target.length);
  await expect(extra.first()).toHaveText("x");
  await expect(first).toHaveText(target + "xx");
  await expect(first.locator("[data-race-extra]").last()).toHaveCSS(
    "color",
    "rgb(255, 129, 139)",
  );
  expect(
    await game
      .locator("[data-race-track]")
      .evaluate((track) => track.scrollWidth <= track.clientWidth),
  ).toBe(true);
  await input.press("Backspace");
  await expect(extra).toHaveCount(1);
  await input.press("Backspace");
  await expect(extra).toHaveCount(0);
  await expect(first).toHaveText(target);
  await input.press("Space");
  await expect(game.locator("[data-race-word]").nth(1)).toHaveAttribute(
    "data-active",
    "true",
  );
});

test("overflow advances the visible window immediately when the active line changes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#typing-game");
  const game = page.getByRole("region", { name: "Speed Type Test" });
  const input = game.getByRole("textbox", { name: "Type the passage" });
  await expect(input).toBeEditable();
  const words = game.locator("[data-race-word]");
  const targets = await words.allTextContents();
  await startRanked(input);
  await replaceTyped(input, targets[0] + "x".repeat(32));
  const viewport = game.locator("[data-race-window]");
  expect(
    await viewport.evaluate((el) => el.scrollHeight > el.clientHeight),
  ).toBe(true);
  const next = await words.evaluateAll((elements) => {
    const top = elements[0].getBoundingClientRect().top;
    return elements.findIndex((el) => el.getBoundingClientRect().top > top + 1);
  });
  expect(next).toBeGreaterThan(0);
  await replaceTyped(
    input,
    [targets[0] + "x".repeat(32), ...targets.slice(1, next)].join(" ") + " ",
  );
  await expect(words.nth(next)).toHaveAttribute("data-active", "true");
  await expect
    .poll(() => viewport.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  await expect
    .poll(() =>
      viewport.evaluate((element) => {
        const active = element.querySelector(
          "[data-active] [data-race-letter]",
        )!;
        const track = element.querySelector("[data-race-track]")!;
        const lineTop =
          active.getBoundingClientRect().top -
          track.getBoundingClientRect().top;
        const expected = Math.min(
          lineTop,
          element.scrollHeight - element.clientHeight,
        );
        return Math.abs(expected - element.scrollTop);
      }),
    )
    .toBeLessThan(2);
});

test("extra letters reflow the entire passage without artificial line breaks", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#typing-game");
  const game = page.getByRole("region", { name: "Speed Type Test" });
  const input = game.getByRole("textbox", { name: "Type the passage" });
  await expect(input).toBeEditable();
  await startRanked(input);
  for (let index = 0; index < 7; index++) {
    await replaceTyped(input, "p");
    await game.getByRole("button", { name: "Restart" }).click();
    await expect(input).toBeEditable();
  }
  await expect(game.locator("#game-passage")).toHaveText(
    typingPassages["greghouse-garden"],
  );
  const targets = typingPassages["greghouse-garden"].split(" ");
  const visitorIndex = targets.indexOf("visitors");
  await replaceTyped(
    input,
    targets.slice(0, visitorIndex + 1).join(" ") + "s".repeat(10),
  );
  const track = game.locator("[data-race-track]");
  // Each line must use the available space before wrapping the next whole word.
  expect(
    await track.evaluate((element) => {
      const boxes = Array.from(
        element.querySelectorAll("[data-race-word]"),
        (word) => word.getBoundingClientRect(),
      );
      const right = element.getBoundingClientRect().right;
      const gap = parseFloat(getComputedStyle(element).columnGap);
      return boxes.slice(1).every((box, index) => {
        const previous = boxes[index];
        if (box.top <= previous.top + 1) return true;
        return right - previous.right + 1 < gap + box.width;
      });
    }),
  ).toBe(true);
});

test("reload reshuffles the opening and each pass through the bank is unique", async ({
  page,
}) => {
  await page.goto("/#typing-game");
  const game = page.getByRole("region", { name: "Speed Type Test" });
  const input = game.getByRole("textbox", { name: "Type the passage" });
  await expect(input).toBeEditable();
  const prompt = game.locator("#game-passage");
  const opening = await prompt.textContent();
  await page.evaluate(() => sessionStorage.setItem("typing-test-random", "0"));
  await page.reload();
  await expect(input).toBeEditable();
  await expect(prompt).not.toHaveText(opening!);
  await startRanked(input);
  const seen = new Set<string>();
  for (let index = 0; index < Object.keys(typingPassages).length; index++) {
    seen.add((await prompt.textContent())!);
    await replaceTyped(input, "x");
    await game.getByRole("button", { name: "Restart" }).click();
    await expect(input).toBeEditable();
  }
  expect(seen.size).toBe(Object.keys(typingPassages).length);
  await expect(prompt).not.toHaveText([...seen].at(-1)!);
});

test("every accepted start is globally counted and verified wins can claim the board", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-10T12:00:00Z") });
  await page.goto("/#typing-game");
  const game = page.getByRole("region", { name: "Speed Type Test" });
  const input = game.getByRole("textbox", { name: "Type the passage" });
  const stats = game.getByLabel("Global typing statistics");
  await expect(input).toBeEditable();
  await expect(stats).toContainText("0Global attempts");
  await page.clock.pauseAt(new Date("2026-12-10T12:01:00Z"));
  await startRanked(input);
  await expect(stats).toContainText("0Global attempts");
  await input.pressSequentially("x");
  await expect(stats).toContainText("1Global attempts");
  await game.getByRole("button", { name: "Restart" }).click();
  await expect(input).toBeEditable();
  await expect(stats).toContainText("1Global attempts");
  const passage = (await game.locator("#game-passage").textContent())!;
  await input.pressSequentially(passage[0]);
  await expect(stats).toContainText("2Global attempts");
  await page.clock.fastForward(passage.length * 100);
  await replaceTyped(input, passage);
  await expect(game.getByText("You won")).toBeVisible();
  await expect(game.locator("[data-win-celebration]")).toBeAttached();
  await expect(stats).toContainText("1Global wins");
  await expect(stats).toContainText("50.0%");
  await game.getByRole("textbox", { name: "Two-letter initials" }).fill("sn");
  await game.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(
    game.getByRole("complementary", { name: "Leaderboard" }),
  ).toContainText("SN");
  await expect(game.getByText("Added to the leaderboard.")).toBeVisible();
  await expect(game.getByRole("button", { name: /practice/i })).toHaveCount(0);
});

test("first keystroke starts immediately and local result appears before verification", async ({
  page,
}) => {
  await page.unroute("**/api/typing/*");
  await mockRankedTyping(page, { startDelayMs: 1000, finishDelayMs: 1500 });
  await page.clock.install({ time: new Date("2026-12-10T12:00:00Z") });
  await page.goto("/#typing-game");
  const game = page.getByRole("region", { name: "Speed Type Test" });
  const input = game.getByRole("textbox", { name: "Type the passage" });
  await expect(input).toBeEditable();
  await expect(
    game.getByText("Updated live across all visitors"),
  ).toBeVisible();
  await page.clock.pauseAt(new Date("2026-12-10T12:01:00Z"));
  await input.click();
  await expect(input).toBeEditable();
  await expect(game.locator("[data-race-ghost]")).toBeHidden();
  const passage = (await game.locator("#game-passage").textContent())!;
  await input.pressSequentially(passage[0]);
  await expect(game.locator("[data-race-ghost]")).toBeVisible();
  await expect(game.getByLabel("Global typing statistics")).toContainText(
    "1Global attempts",
  );
  await page.clock.fastForward(passage.length * 100);
  await replaceTyped(input, passage);
  await expect(game.locator("[data-estimated]")).toBeVisible();
  await expect(game.getByRole("button", { name: "Try again" })).toBeDisabled();
  await expect(game.getByText("You won")).toHaveCount(0);
  await expect(game.getByRole("status")).toContainText("100%");
  await expect(game.getByText("You won")).toBeVisible();
  await expect(game.locator("[data-win-celebration]")).toBeAttached();
  await expect(game.locator("[data-estimated]")).toHaveCount(0);
  await expect(game.getByRole("button", { name: "Try again" })).toBeEnabled();
});
