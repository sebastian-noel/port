import { expect, test } from "@playwright/test";

test("mobile toolbar resizes leave the idle wave unallocated while scrolling", async ({
  browser,
}, testInfo) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto("/");
  const field = page.locator(".tile-field");
  await expect(page.locator(".intro-name")).toHaveAttribute(
    "data-intro-state",
    "complete",
    { timeout: 10000 },
  );
  await expect(field).toHaveAttribute("data-wave", "idle");
  const result = await field.evaluate(async (element) => {
    let allocations = 0;
    const observer = new MutationObserver((records) => {
      allocations += records.length;
    });
    observer.observe(element, {
      attributes: true,
      attributeFilter: ["width", "height"],
    });
    const height = innerHeight;
    const descriptor = Object.getOwnPropertyDescriptor(window, "innerHeight");
    const project = document.querySelector("[data-project='permanence']")!;
    const top = project.getBoundingClientRect().top + scrollY;
    for (let step = 0; step < 12; step++) {
      // Model toolbar expansion/collapse without changing the layout viewport.
      Object.defineProperty(window, "innerHeight", {
        configurable: true,
        value: height - (step % 2) * 80,
      });
      window.scrollTo({ top: top + (step % 2) * 300, behavior: "instant" });
      window.dispatchEvent(new Event("resize"));
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
    }
    if (descriptor) Object.defineProperty(window, "innerHeight", descriptor);
    observer.disconnect();
    return { allocations, scroll: scrollY };
  });
  expect(result.scroll).toBeGreaterThan(0);
  expect(result.allocations).toBe(0);
  await page.locator("[data-project='permanence']").screenshot({
    path: testInfo.outputPath("mobile-featured-project.png"),
  });

  await page.setViewportSize({ width: 844, height: 390 });
  await expect(field).toHaveCSS("width", "844px");
  await expect(field).toHaveCSS("height", "390px");
  await expect(field).toHaveAttribute("width", "0");
  await context.close();
});

test("desktop height changes still resize the decorative field", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.setViewportSize({ width: 1280, height: 1100 });
  await expect(page.locator(".tile-field")).toHaveAttribute("height", "0");
  await expect(page.locator(".tile-field")).toHaveCSS("height", "1100px");
});
