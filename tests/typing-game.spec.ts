import { expect, test } from "@playwright/test";
import { typingPassages } from "../app/_content/typing-passages";
import { scoreWpm, winWpm } from "../app/_lib/typing-race";

test("every portfolio passage has at most twenty five lowercase words and no digits or punctuation", () => {
  for (const [id, passage] of Object.entries(typingPassages)) {
    expect(passage, id).toMatch(/^[a-z]+(?: [a-z]+){0,24}$/);
  }
  expect(new Set(Object.values(typingPassages)).size).toBe(
    Object.keys(typingPassages).length,
  );
});

test("only correctly completed words earn WPM and 101 is the win boundary", () => {
  const words = ["some", "mornings"];
  expect(scoreWpm(words, ["some", "mornin"], 1000)).toBe(60);
  expect(scoreWpm(words, ["somex", "mornings"], 1000)).toBe(96);
  const elapsedAt = (wpm: number) => (13 * 12_000) / wpm;
  expect(scoreWpm(words, words, elapsedAt(100))).toBeLessThan(winWpm);
  expect(scoreWpm(words, words, elapsedAt(100.99))).toBeLessThan(winWpm);
  expect(scoreWpm(words, words, elapsedAt(winWpm))).toBe(winWpm);
});

test("space advances an unfinished word, the ghost interpolates, and Tab then Enter restarts", async ({
  page,
}, testInfo) => {
  await page.clock.install({ time: new Date("2026-12-10T12:00:00Z") });
  await page.goto("/#typing-game");
  const game = page.getByRole("region", { name: "Speed Type Test" });
  const input = game.getByRole("textbox", { name: "Type the passage" });
  const leaderboard = game.getByRole("complementary", { name: "Leaderboard" });
  await expect(leaderboard).toContainText("Ranked races coming soon.");
  const keyboard = game.locator("[data-race-keyboard]");
  await expect(keyboard).toBeVisible();
  await expect(
    game.getByText("Can you beat me in a typing speed test?"),
  ).toBeVisible();
  await expect(
    game.getByText("100 WPM ghost · My average typing speed"),
  ).toBeVisible();
  await expect(
    game.getByText(/press tab then enter to restart/i),
  ).toBeVisible();
  await expect(keyboard.locator("[data-code]")).toHaveCount(34);
  // Read all positions in one frame while the browser settles the anchor scroll.
  const { fieldBox, sidebarBox, keyboardBox, gameBox } = await game.evaluate(
    (section) => ({
      fieldBox: section.querySelector("input")!.getBoundingClientRect(),
      sidebarBox: section.querySelector("aside")!.getBoundingClientRect(),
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
  await game.getByRole("button", { name: "Start race" }).click();
  await expect(input).toBeFocused();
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
  await expect(input).toHaveValue(`${firstWord.slice(0, 2)} `);
  await expect(words.nth(1)).toHaveAttribute("data-active", "true");
  await expect(words.first().locator('[data-state="missed"]')).toHaveCount(
    firstWord.length - 2,
  );

  const ghost = game.locator("[data-race-ghost]");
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
  expect(second).toBeLessThan(letterWidth);

  await input.press("Backspace");
  await expect(words.first()).toHaveAttribute("data-active", "true");
  await page.keyboard.press("Tab");
  await expect(game.getByRole("button", { name: "Restart" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  await expect(prompt).not.toHaveText(opening);
});

test("desktop results and the only retry button are centered under the passage", async ({
  page,
}, testInfo) => {
  await page.clock.install({ time: new Date("2026-12-10T12:00:00Z") });
  await page.goto("/#typing-game");
  await page.clock.pauseAt(new Date("2026-12-10T12:01:00Z"));

  const game = page.getByRole("region", { name: "Speed Type Test" });
  const input = game.getByRole("textbox", { name: "Type the passage" });
  const passage = (await game.locator("#game-passage").textContent())!;
  await input.fill(passage[0]);
  await page.clock.fastForward(passage.length * 150);
  await input.fill(passage);

  const result = game.getByRole("status");
  await expect(result.getByText("WPM", { exact: true })).toBeVisible();
  await expect(result.getByText("Accuracy", { exact: true })).toBeVisible();
  await expect(result).not.toContainText(/you won|try again/i);
  const retry = game.getByRole("button", { name: "Try again" });
  await expect(retry).toHaveCount(1);
  await expect(retry).toBeFocused();
  const field = (await input.boundingBox())!;
  const center = field.x + field.width / 2;
  for (const item of [result, retry]) {
    const box = (await item.boundingBox())!;
    expect(box.x + box.width / 2).toBeCloseTo(center, 0);
  }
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
  await page.clock.pauseAt(new Date("2026-12-10T12:01:00Z"));

  const game = page.getByRole("region", { name: "Speed Type Test" });
  await expect(game.locator("[data-race-keyboard]")).toBeHidden();
  const leaderboard = game.getByRole("complementary", { name: "Leaderboard" });
  const input = game.getByRole("textbox", { name: "Type the passage" });
  const fieldBox = (await input.boundingBox())!;
  const sidebarBox = (await leaderboard.boundingBox())!;
  expect(sidebarBox.y).toBeGreaterThan(fieldBox.y + fieldBox.height);
  const words = game.locator("[data-race-word]");
  const passage = (await words.allTextContents()).join(" ");
  await game.getByRole("button", { name: "Start race" }).click();
  await expect(input).toBeFocused();
  await input.fill(passage[0]);
  await page.clock.fastForward(passage.length * 110);
  const lastSpace = passage.lastIndexOf(" ");
  await input.fill(passage.slice(0, lastSpace + 1));
  await expect(words.last()).toBeInViewport();
  await input.fill(passage);
  await expect(game.getByRole("status")).toContainText("You won");
  await expect(
    game.getByRole("status").getByText("100%", { exact: true }),
  ).toBeVisible();
  const retry = game.getByRole("button", { name: "Try again" });
  await expect(retry).toBeFocused();
  await page.clock.resume();
  await game.screenshot({
    path: testInfo.outputPath("typing-phone-result.png"),
  });
  await retry.click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  expect(
    await game.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
});
