import { expect, test } from "@playwright/test";
test("phone footer has two credits then one row of five links", async ({
  page,
}) => {
  await page.goto("/privacy");
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 360, 375, 390, 430, 600]) {
    await page.setViewportSize({ width, height: 844 });
    const footer = page.getByRole("contentinfo");
    const rects = await footer
      .locator(".site-footer > span, nav a")
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const { top, left, right, height } = node.getBoundingClientRect();
          return { top, left, right, height };
        }),
      );
    expect(rects).toHaveLength(7);
    expect(rects[0].top).toBeLessThan(rects[1].top);
    expect(rects[1].top).toBeLessThan(rects[2].top);
    for (const link of rects.slice(2)) {
      expect(link.top).toEqual(rects[2].top);
      expect(link.left).toBeGreaterThanOrEqual(0);
      expect(link.right).toBeLessThanOrEqual(width);
      expect(link.height).toBeGreaterThanOrEqual(44);
    }
  }
});
