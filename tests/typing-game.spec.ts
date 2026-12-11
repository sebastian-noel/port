import { expect, test } from "@playwright/test";
import { scoreWpm, winWpm } from "../app/_lib/typing-race";

test("only correctly completed words earn WPM and 101 is the win boundary", () => {
  const words = ["some", "mornings"];
  expect(scoreWpm(words, ["some", "mornin"], 1000)).toBe(60);
  expect(scoreWpm(words, ["somex", "mornings"], 1000)).toBe(96);
  const elapsedAt = (wpm: number) => (13 * 12_000) / wpm;
  expect(scoreWpm(words, words, elapsedAt(100))).toBeLessThan(winWpm);
  expect(scoreWpm(words, words, elapsedAt(100.99))).toBeLessThan(winWpm);
  expect(scoreWpm(words, words, elapsedAt(winWpm))).toBe(winWpm);
});

test("space advances an unfinished word, the ghost interpolates, and Shift+Enter restarts", async ({
  page,
}, testInfo) => {
  await page.clock.install({ time: new Date("2026-12-10T12:00:00Z") });
  await page.goto("/#typing-game");
  const game = page.getByRole("region", { name: "Ghostwriter" });
  const input = game.getByRole("textbox", { name: "Type the passage" });
  const leaderboard = game.getByRole("complementary", { name: "Leaderboard" });
  await expect(leaderboard).toContainText("Ranked races coming soon.");
  const keyboard = game.locator("[data-race-keyboard]");
  await expect(keyboard).toBeVisible();
  await expect(keyboard.locator("[data-code]")).toHaveCount(34);
  const fieldBox = (await input.boundingBox())!;
  const sidebarBox = (await leaderboard.boundingBox())!;
  const keyboardBox = (await keyboard.boundingBox())!;
  const gameBox = (await game.boundingBox())!;
  const center = gameBox.x + gameBox.width / 2;
  expect(fieldBox.x + fieldBox.width / 2).toBeCloseTo(center, 0);
  expect(keyboardBox.x + keyboardBox.width / 2).toBeCloseTo(center, 0);
  expect(sidebarBox.x).toBeGreaterThan(fieldBox.x + fieldBox.width);
  expect(keyboardBox.y).toBeGreaterThan(fieldBox.y + fieldBox.height);
  await game.screenshot({ path: testInfo.outputPath("typing-desktop.png") });
  await page.clock.pauseAt(new Date("2026-12-10T12:01:00Z"));

  const words = game.locator("[data-race-word]");
  await expect(words).toHaveCount(30);
  await game.getByRole("button", { name: "Start race" }).click();
  await expect(input).toBeFocused();
  await input.press("Space");
  await expect(input).toHaveValue("");
  await page.keyboard.down("s");
  const sKey = keyboard.locator('[data-code="KeyS"]');
  await expect(sKey).toHaveAttribute("data-pressed", "");
  await page.keyboard.up("s");
  await expect(sKey).not.toHaveAttribute("data-pressed", "");
  await input.pressSequentially("o  ");
  await expect(input).toHaveValue("so ");
  await expect(words.nth(1)).toHaveAttribute("data-active", "true");
  await expect(words.first().locator('[data-state="missed"]')).toHaveCount(2);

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
  const opening = await words.first().textContent();
  await input.press("Shift+Enter");
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  await expect(words.first()).not.toHaveText(opening ?? "");
});

test("a phone viewport can finish and retry a race with the native input", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 690 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install({ time: new Date("2026-12-10T12:00:00Z") });
  await page.goto("/#typing-game");
  await page.clock.pauseAt(new Date("2026-12-10T12:01:00Z"));

  const game = page.getByRole("region", { name: "Ghostwriter" });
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
  await expect(game.getByRole("status")).toContainText("100% accuracy");
  const retry = game.getByRole("button", { name: "Race again" });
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
