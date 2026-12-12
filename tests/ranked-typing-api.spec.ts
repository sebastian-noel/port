import { expect, test } from "@playwright/test";

test("ranked routes reject cross-origin writes and missing sessions", async ({
  request,
}) => {
  const badOrigin = await request.post("/api/typing/start", {
    headers: { Origin: "https://other.example" },
    data: { requestId: "00000000-0000-0000-0000-000000000001" },
  });
  expect(badOrigin.status()).toBe(403);
  expect(await badOrigin.json()).toEqual({ error: "origin_rejected" });
  const noSession = await request.post("/api/typing/start", {
    headers: { Origin: "http://127.0.0.1:3000" },
    data: { requestId: "00000000-0000-0000-0000-000000000001" },
  });
  expect(noSession.status()).toBe(403);
  expect(await noSession.json()).toEqual({ error: "session_required" });
});

test("unconfigured database leaves the game unavailable rather than fabricated stats", async ({
  page,
  request,
}) => {
  const state = await request.get("/api/typing/state");
  expect(state.status()).toBe(503);
  expect(await state.json()).toEqual({ error: "unavailable" });
  await page.goto("/#typing-game");
  const game = page.getByRole("region", { name: "Speed Type Test" });
  await expect(
    game.getByRole("textbox", { name: "Type the passage" }),
  ).toBeDisabled();
  await expect(
    game.getByText("Ranked races are temporarily unavailable."),
  ).toBeVisible();
  await expect(game.getByRole("button", { name: /practice/i })).toHaveCount(0);
});
