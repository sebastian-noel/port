import { expect, test } from "@playwright/test";

test("experience details open individually, globally, and with the keyboard", async ({
  page,
}) => {
  await page.goto("/experiences");
  const first = page.locator("#bny");
  const disclosure = first.locator("summary");
  await expect(page.locator("details[open]")).toHaveCount(0);
  await expect(first.getByRole("heading", { level: 2 })).toBeVisible();
  await expect(first.getByText(/Built Azure infrastructure/)).toBeVisible();
  await expect(first.getByRole("link", { name: /LinkedIn/ })).not.toBeVisible();
  await disclosure.focus();
  await page.keyboard.press("Enter");
  await expect(first.locator("details")).toHaveAttribute("open", "");
  await expect(first.getByRole("link", { name: /LinkedIn/ })).toBeVisible();
  await expect(page.locator("details[open]")).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Show all details" }),
  ).toHaveCount(0);
  await disclosure.click();
  await expect(page.locator("details[open]")).toHaveCount(0);
});

test("image carousels support controls and keyboard without leaving their bounds", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/experiences");
  const gallery = page
    .locator("#bny")
    .getByRole("region", { name: "BNY image gallery" });
  await expect(
    gallery.getByRole("button", { name: "Previous image" }),
  ).toBeEnabled();
  await gallery.getByRole("button", { name: "Next image" }).click();
  await expect(
    gallery.getByRole("button", { name: "Show image 2" }),
  ).toHaveAttribute("aria-pressed", "true");
  const viewport = gallery.getByLabel(
    "Images. Use left and right arrow keys to browse.",
    { exact: true },
  );
  await viewport.focus();
  await page.keyboard.press("End");
  await expect(
    gallery.getByRole("button", { name: "Next image" }),
  ).toBeEnabled();
  await page.keyboard.press("ArrowRight");
  await expect(
    gallery.getByRole("button", { name: "Show image 1" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(
    gallery.getByRole("button", { name: "Show image 3" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Home");
  await expect(
    gallery.getByRole("button", { name: "Previous image" }),
  ).toBeEnabled();
  await gallery.getByRole("button", { name: "Show image 3" }).click();
  await expect(
    gallery.getByRole("button", { name: "Next image" }),
  ).toBeEnabled();
  await expect(
    page.locator("#bny-spring").getByRole("button", { name: "Show image 1" }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("timeline tracks scrolling, navigates anchors, and leaves mobile navigation clear", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/experiences");
  await expect(page.getByText("7 experiences", { exact: true })).toHaveCount(0);
  await page.goto("/experiences#knight-hacks");
  await expect(page.locator("#knight-hacks")).toBeInViewport();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("combobox")).toHaveCount(0);
  await page.locator("#ucf-ai summary").click();
  const mentors = page.getByRole("heading", { name: /^mentors?$/i });
  await expect(mentors).toHaveCount(1);
  await expect(
    page.locator("#ucf-ai").getByRole("heading", { name: "Mentors" }),
  ).toBeVisible();
});

test("visible experience reveals wait for the previous entrance", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/experiences");
  const first = page.locator("#knight-hacks");
  const second = page.locator("#graphics-programming-knights");
  const third = page.locator("#bny");
  await expect(second).toHaveAttribute("data-reveal", "pending");
  await expect(first).not.toHaveAttribute("data-reveal", /.+/);

  await page.evaluate(() => {
    const events: string[] = [];
    function record(event: AnimationEvent) {
      const target = event.target as HTMLElement;
      if (event.pseudoElement || !target.hasAttribute("data-experience-card"))
        return;
      events.push(
        `${target.closest("article")?.id} ${event.type} ${event.elapsedTime}`,
      );
      document.documentElement.dataset.reveals = events.join("|");
    }
    document.addEventListener("animationstart", record);
    document.addEventListener("animationend", record);
  });

  await page.setViewportSize({ width: 1280, height: 2250 });
  await expect(third).not.toHaveAttribute("data-reveal", /.+/);
  await expect(page.locator("html")).toHaveAttribute(
    "data-reveals",
    /^graphics-programming-knights animationstart 0\|graphics-programming-knights animationend 0\.5\|bny animationstart 0\|bny animationend 0\.5/,
  );
});

test("experience headings fit one line and the layout supports enlarged text", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/experiences");
  await page.evaluate(() => document.fonts.ready);
  const gpk = page.locator("#graphics-programming-knights");
  await expect(gpk.getByRole("heading", { level: 2 })).toHaveText("Dev Lead");
  await expect(gpk.getByText("Prev Co-founder & Secretary")).toBeVisible();
  for (const width of [1600, 1280, 1100, 900, 768, 481, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect(page.locator("#bny .experience-card")).toBeVisible();
    const card = page.locator("#bny [aria-roledescription=carousel]");
    expect((await card.boundingBox())!.width).toBeGreaterThan(width * 0.55);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const wrappedTitles = await page
      .locator(".timeline-entry h2")
      .evaluateAll((headings) =>
        headings.flatMap((heading) => {
          const range = document.createRange();
          range.selectNodeContents(heading);
          return range.getClientRects().length > 1 ? [heading.textContent] : [];
        }),
      );
    expect(wrappedTitles, `Wrapped role titles at ${width}px`).toEqual([]);
    if (width === 1280 || width === 390) {
      await page.screenshot({
        path: testInfo.outputPath(`experiences-${width}.png`),
      });
    }
  }
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  for (const summary of await page.locator("article summary").all())
    await summary.click();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    await page
      .locator("#bny")
      .evaluate((element) => element.getAnimations({ subtree: true }).length),
  ).toBe(0);
  expect(errors).toEqual([]);
});

test("details remain usable without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:3000/experiences#bny");
  await page.locator("#bny summary").click();
  await expect(
    page.locator("#bny").getByRole("link", { name: /LinkedIn/ }),
  ).toBeVisible();
  await expect(page.locator("#bny h2")).toHaveText("Software Engineer Intern");
  await context.close();
});
