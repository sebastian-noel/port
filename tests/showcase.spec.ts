import { expect, test } from "@playwright/test";

test.use({ video: { mode: "on", size: { width: 1280, height: 900 } } });

test("showcase has a centered lead project and balanced outer margins", async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const showcase = page.getByRole("region", { name: "Featured Projects" });
  const experiences = page.getByRole("region", { name: "What has shaped me" });
  await expect(showcase.getByRole("link")).toHaveCount(3);
  await expect(showcase.getByRole("listitem")).toHaveCount(5);
  await expect(showcase.locator("li img")).toHaveCount(5);
  for (const label of [
    "2nd Best Overall, out of 85 projects",
    "3rd Best Overall, out of 86 projects",
    "1st Best Overall, out of 212 projects",
    "1st NVIDIA, out of 21 projects",
    "1st Hugging Face, out of 78 projects",
  ]) {
    await expect(
      showcase.getByRole("listitem", { name: label, exact: true }),
    ).toBeVisible();
  }
  await expect(page.getByRole("button", { name: /motion/ })).toHaveCount(0);
  await expect(showcase.locator("[data-project] svg")).toHaveCount(3);
  await expect(showcase).not.toContainText(
    /HackUSF|Knight Hacks IX|BloomKnights/,
  );
  expect(
    await showcase
      .locator("[data-project='permanence'] [data-award]")
      .evaluateAll((elements) =>
        elements.map((element) => element.getAttribute("data-award")),
      ),
  ).toEqual(["nvidia", "overall", "hugging-face"]);
  expect(
    await showcase
      .locator("[data-project='permanence'] [data-award]")
      .evaluateAll((elements) => {
        const [left, center, right] = elements.map((element) =>
          element.getBoundingClientRect(),
        );
        return center.top < left.top && center.top < right.top;
      }),
  ).toBe(true);
  const boxes = await page.locator("[data-project]").evaluateAll((elements) =>
    Object.fromEntries(
      elements.map((element) => {
        const box = element.getBoundingClientRect();
        return [
          element.getAttribute("data-project"),
          { left: box.left, right: box.right, width: box.width },
        ];
      }),
    ),
  );
  expect(boxes.recall.right).toBeLessThan(boxes.permanence.left);
  expect(boxes.permanence.right).toBeLessThan(boxes.greghouse.left);
  expect(boxes.permanence.width).toBeGreaterThan(boxes.recall.width * 1.3);
  expect(boxes.recall.width).toBeGreaterThan(390);
  expect(boxes.permanence.width).toBeGreaterThan(530);
  expect(
    Math.abs(boxes.recall.left - (1440 - boxes.greghouse.right)),
  ).toBeLessThan(1);
  for (const width of [1200, 1280, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 1100 });
    const projects = (await showcase
      .locator("[data-project-stage]")
      .boundingBox())!;
    const panels = experiences.locator("[data-experience]");
    const firstPanel = (await panels.first().boundingBox())!;
    const lastPanel = (await panels.last().boundingBox())!;
    expect(firstPanel.x).toBeCloseTo(projects.x, 0);
    expect(lastPanel.x + lastPanel.width).toBeCloseTo(
      projects.x + projects.width,
      0,
    );

    const frames = await page
      .locator("[data-showcase-media]")
      .evaluateAll((elements) =>
        elements.map((element) => {
          const box = element.getBoundingClientRect();
          return { ratio: box.width / box.height, bottom: box.bottom };
        }),
      );
    const sizes = await page.locator("[data-award]").evaluateAll((elements) =>
      elements.map((element) => ({
        width: (element as HTMLElement).offsetWidth,
        height: (element as HTMLElement).offsetHeight,
      })),
    );
    sizes.forEach((size) => expect(size).toEqual(sizes[0]));
    frames.forEach((frame) => {
      expect(frame.ratio).toBeCloseTo(16 / 9, 1);
      expect(Math.abs(frame.bottom - frames[0].bottom)).toBeLessThan(1);
    });
    const bottoms = await page
      .locator("[data-project]")
      .evaluateAll((elements) =>
        elements.map((element) => element.getBoundingClientRect().bottom),
      );
    expect(Math.max(...bottoms) - Math.min(...bottoms)).toBeLessThan(1);
  }
  await page.setViewportSize({ width: 1440, height: 1100 });
  const headingGap = await page.locator("#workspace").evaluate((section) => {
    const heading = section.querySelector("h2")!.getBoundingClientRect();
    const badge = section
      .querySelector("[data-project='recall'] [data-award]")!
      .getBoundingClientRect();
    return badge.top - heading.bottom;
  });
  expect(headingGap).toBeLessThan(75);
  expect(headingGap).toBeGreaterThan(0);
  expect(
    Math.abs((boxes.permanence.left + boxes.permanence.right) / 2 - 720),
  ).toBeLessThan(1);
  await page
    .locator("#workspace")
    .evaluate((element) =>
      window.scrollTo(
        0,
        element.getBoundingClientRect().top + window.scrollY - 100,
      ),
    );
  await page
    .locator("#workspace")
    .screenshot({ path: testInfo.outputPath("showcase-desktop.png") });
  await page
    .getByRole("region", { name: "What has shaped me" })
    .scrollIntoViewIfNeeded();
  await page.getByRole("region", { name: "What has shaped me" }).screenshot({
    path: testInfo.outputPath("showcase-experiences.png"),
  });
  const footer = page.getByRole("contentinfo");
  await expect(footer).toContainText("Made with by Sebastian");
  await expect(footer.getByRole("img", { name: "love" })).toBeVisible();
  await expect(footer.locator(".footer-heart svg")).toHaveCount(1);
  const credit = await footer.locator(".footer-credit").boundingBox();
  expect(Math.abs(credit!.x + credit!.width / 2 - 720)).toBeLessThan(1);
  await footer.screenshot({ path: testInfo.outputPath("showcase-footer.png") });
  await page.getByRole("link", { name: "Permanence", exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/permanence$/);
});

test("scroll reveals in order and hover lifts, zooms, and restores color", async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => {
    const original = Element.prototype.animate;
    const reveals: { project: string; duration: number; delay: number }[] = [];
    const projectAnimations: Animation[] = [];
    Object.assign(window, {
      showcaseReveals: reveals,
      showcaseAnimations: projectAnimations,
    });
    Element.prototype.animate = function (keyframes, options) {
      const project = this.hasAttribute("data-project-reveal")
        ? this.closest("[data-project]")?.getAttribute("data-project")
        : null;
      if (project && typeof options === "object")
        reveals.push({
          project,
          duration: Number(options.duration),
          delay: Number(options.delay ?? 0),
        });
      const animation = original.call(this, keyframes, options);
      if (project) {
        // Hold the initial state while assertions and screenshots run on slow CI.
        animation.playbackRate = 0;
        projectAnimations.push(animation);
      }
      return animation;
    };
  });
  await page.goto("/");
  await expect(page.locator("[data-motion]")).toHaveAttribute(
    "data-motion",
    "playing",
  );
  await expect(
    page.locator("[data-project='permanence'] [data-project-reveal]"),
  ).toHaveCSS("opacity", "0");
  await page.locator("[data-project-stage]").evaluate((element) =>
    window.scrollTo({
      top: element.getBoundingClientRect().top + window.scrollY - 280,
      behavior: "instant",
    }),
  );
  await expect
    .poll(() =>
      page.evaluate(() =>
        (
          window as Window & { showcaseReveals?: { project: string }[] }
        ).showcaseReveals?.map((reveal) => reveal.project),
      ),
    )
    .toEqual(["recall", "greghouse", "permanence"]);
  await page.mouse.move(2, 120);
  const timings = await page.evaluate(
    () =>
      (
        window as Window & {
          showcaseReveals?: { duration: number; delay: number }[];
        }
      ).showcaseReveals!,
  );
  expect(timings).toEqual([
    { project: "recall", duration: 500, delay: 0 },
    { project: "greghouse", duration: 500, delay: 400 },
    { project: "permanence", duration: 500, delay: 800 },
  ]);
  await expect(page.locator("[data-project-skeleton]")).toHaveCount(0);
  await page.evaluate(() => {
    const animations = (window as Window & { showcaseAnimations?: Animation[] })
      .showcaseAnimations!;
    animations.forEach((animation) => {
      animation.playbackRate = 1;
      animation.play();
    });
  });
  await expect(
    page.locator("[data-project='permanence'] [data-project-reveal]"),
  ).toHaveCSS("opacity", "1");
  const project = page.getByRole("link", { name: "Permanence", exact: true });
  const visual = project.locator("[data-showcase-visual]");
  await expect(visual).toHaveCSS("filter", "grayscale(1)");
  const badgeTransforms = () =>
    project.locator("[data-award]").evaluateAll((elements) =>
      elements.map((element) => {
        const matrix = new DOMMatrixReadOnly(
          getComputedStyle(element).transform,
        );
        return {
          angle: Math.atan2(matrix.b, matrix.a),
          scale: Math.hypot(matrix.a, matrix.b),
          x: matrix.e,
          y: matrix.f,
        };
      }),
    );
  const restingBadges = await badgeTransforms();
  expect(restingBadges[0].angle).toBeLessThan(0);
  expect(restingBadges[2].angle).toBeGreaterThan(0);
  for (const slug of ["recall", "greghouse"]) {
    const angle = await page
      .locator(`[data-project='${slug}'] [data-award]`)
      .evaluate((element) => {
        const matrix = new DOMMatrixReadOnly(
          getComputedStyle(element).transform,
        );
        return Math.atan2(matrix.b, matrix.a);
      });
    if (slug === "recall") expect(angle).toBeLessThan(0);
    else expect(angle).toBeGreaterThan(0);
  }
  // Park the pointer before scrolling the project underneath it.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.mouse.move(640, 520);
  await project.evaluate((link) =>
    window.scrollBy({
      top: link.getBoundingClientRect().top + link.clientHeight / 2 - 520,
      behavior: "instant",
    }),
  );
  await expect(project).toHaveCSS("transform", "none");
  await expect(project).not.toHaveAttribute("data-hovered");
  await project.hover({ position: { x: 60, y: 130 } });
  await expect(project).toHaveAttribute("data-hovered", "true");
  await expect(visual).toHaveCSS("filter", "grayscale(0)");
  await expect(visual).toHaveCSS("transform", "matrix(1.06, 0, 0, 1.06, 0, 0)");
  await expect(project).toHaveCSS(
    "transform",
    "matrix(1.025, 0, 0, 1.025, 0, -8)",
  );
  const hoveringBadges = await badgeTransforms();
  hoveringBadges.forEach((badge, index) => {
    expect(badge.angle).toBeCloseTo(restingBadges[index].angle, 3);
    expect(badge.scale).toBeGreaterThan(restingBadges[index].scale);
    expect(badge.y).toBeLessThan(restingBadges[index].y);
  });
  expect(hoveringBadges[0].x).toBeLessThan(0);
  expect(hoveringBadges[2].x).toBeGreaterThan(0);
  await page
    .locator("#workspace")
    .screenshot({ path: testInfo.outputPath("showcase-hover.png") });
  await page.mouse.move(0, 0);
  await expect(visual).toHaveCSS("filter", "grayscale(1)");
  await project.focus();
  await expect(visual).toHaveCSS("filter", "grayscale(0)");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(project).toHaveCSS("transform", "none");
  await expect(visual).toHaveCSS("transform", "none");
  const reducedBadges = await badgeTransforms();
  reducedBadges.forEach((badge, index) => {
    expect(badge.angle).toBeCloseTo(restingBadges[index].angle, 3);
    expect(badge.scale).toBeCloseTo(1, 3);
    expect(badge.x).toBe(0);
    expect(badge.y).toBe(0);
  });
  await expect(page.locator("[data-motion]")).toHaveAttribute(
    "data-motion",
    "paused",
  );
  expect(
    await page
      .locator("[data-project]")
      .evaluateAll((elements) =>
        elements.every((element) => getComputedStyle(element).opacity === "1"),
      ),
  ).toBe(true);
});

test("mobile leads with Permanence and keeps visible keyboard links", async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  expect(
    await page
      .locator("[data-project]")
      .evaluateAll((elements) =>
        elements.map((element) => element.getAttribute("data-project")),
      ),
  ).toEqual(["permanence", "recall", "greghouse"]);
  const topPositions = await page
    .locator("[data-project]")
    .evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().top),
    );
  expect(topPositions[0]).toBeLessThan(topPositions[1]);
  expect(topPositions[1]).toBeLessThan(topPositions[2]);
  for (const width of [320, 375, 390, 768, 900, 1024, 1199, 1200, 1920]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      `${width}px overflow`,
    ).toBe(true);
    const badgeSizes = await page
      .locator("[data-award]")
      .evaluateAll((elements) =>
        elements.map((element) => [
          (element as HTMLElement).offsetWidth,
          (element as HTMLElement).offsetHeight,
        ]),
      );
    badgeSizes.forEach((size) => expect(size).toEqual(badgeSizes[0]));
    expect(
      await page.locator("[data-project]").evaluateAll((elements) =>
        elements.every((element) => {
          const frame = element
            .querySelector("[data-showcase-media]")!
            .getBoundingClientRect();
          const title = element
            .querySelector("[data-project-copy]")!
            .getBoundingClientRect();
          const description = element
            .querySelector("[data-project-description]")!
            .getBoundingClientRect();
          const awards = [...element.querySelectorAll("[data-award]")];
          return (
            title.top >= frame.top &&
            title.bottom <= frame.bottom &&
            description.top >= frame.bottom &&
            awards.every((award) => {
              const badge = award.getBoundingClientRect();
              const logo = award.querySelector("img")!.getBoundingClientRect();
              const rank = award
                .querySelector("strong")!
                .getBoundingClientRect();
              return (
                badge.top < frame.top &&
                badge.bottom > frame.top &&
                badge.bottom < frame.top + 40 &&
                logo.left < rank.left
              );
            })
          );
        }),
      ),
      `${width}px title overlay, description below, logo-left awards attached to media`,
    ).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .locator("[data-project='permanence']")
    .evaluate((element) =>
      window.scrollTo(
        0,
        element.getBoundingClientRect().top + window.scrollY - 120,
      ),
    );
  await page
    .locator("[data-project='permanence']")
    .screenshot({ path: testInfo.outputPath("showcase-mobile.png") });
  const link = page.getByRole("link", {
    name: "Infrastructure engineering",
    exact: true,
  });
  await link.focus();
  await expect(link).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/experiences#bny$/);
});

test("homepage clips leave interaction to the project links", async ({
  page,
}) => {
  await page.goto("/");
  for (const slug of ["permanence", "recall", "greghouse"]) {
    const clip = page.locator(`[data-project="${slug}"] a video`);
    await expect(clip).toHaveAttribute("data-src", `/media/videos/${slug}.mp4`);
    await expect(clip).toHaveJSProperty("controls", false);
    await expect(clip).toHaveJSProperty("loop", true);
    await expect(clip).toHaveCSS("pointer-events", "none");
  }
});

test("showcase stays readable without JavaScript and loads only approved media", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  const media: string[] = [];
  page.on("request", (request) => {
    if (["image", "media"].includes(request.resourceType()))
      media.push(request.url());
  });
  await page.goto("/");
  await expect(page.locator("[data-project]")).toHaveCount(3);
  await expect(
    page.getByText("Video placeholder", { exact: true }),
  ).toHaveCount(0);
  const card = page.locator('[data-project="permanence"]');
  const poster = card.getByRole("img", { name: /Permanence rover/ });
  await expect(poster).toHaveAttribute("src", /permanence-opening/);
  await expect(card.locator("video")).toHaveAttribute(
    "poster",
    "/media/permanence-opening.webp",
  );
  await poster.scrollIntoViewIfNeeded();
  await expect(poster).toBeVisible();
  await expect
    .poll(() =>
      poster.evaluate((element) => (element as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  expect(media.filter((url) => /ytimg|\.webm|\.mp4/.test(url))).toEqual([]);
  await page.getByRole("link", { name: "Greghouse", exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/greghouse$/);
  await context.close();
});

test("scrolling into the experiences leaves the panels and idle tile field still", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.addEventListener("port:cancel-intro", () => {
      document.documentElement.setAttribute("data-intro-cancelled", "");
    });
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (keyframes, options) {
      if (this.hasAttribute("data-experience")) {
        this.setAttribute("data-panel-animated", "");
      }
      return animate.call(this, keyframes, options);
    };
  });
  await page.goto("/");
  const section = page.getByRole("region", { name: "What has shaped me" });
  const bny = section.locator('[data-experience="bny"]');
  const ucf = section.locator('[data-experience="ucf-ai"]');
  const tileField = page.locator(".tile-field");
  const { x, y, top } = await ucf.evaluate((panel) => {
    const box = panel.getBoundingClientRect();
    return { x: box.left + 48, y: 420, top: window.scrollY + box.top - 300 };
  });
  await page.mouse.move(x, y);
  await expect(tileField).toHaveAttribute("data-wave", "active");
  await page.evaluate(
    (target) => window.scrollTo({ top: target, behavior: "instant" }),
    top,
  );
  await expect(page.locator("html")).toHaveAttribute(
    "data-intro-cancelled",
    "",
  );
  await expect(page.locator(".intro-name")).toHaveAttribute(
    "data-intro-state",
    "complete",
  );
  await expect(tileField).toHaveAttribute("data-wave", "idle");
  await expect(tileField).toHaveCSS("visibility", "hidden");
  await expect(tileField).toHaveAttribute("width", "0");
  await expect(tileField.locator("*")).toHaveCount(0);
  const colors = await section
    .locator("[data-experience]")
    .evaluateAll((panels) =>
      panels.map((panel) => {
        const style = getComputedStyle(panel);
        return [style.backgroundImage, style.backgroundColor];
      }),
    );
  expect(colors).toEqual([
    ["none", "rgb(38, 72, 101)"],
    ["none", "rgb(77, 70, 105)"],
    ["none", "rgb(104, 58, 71)"],
  ]);

  const session = await page.context().newCDPSession(page);
  await session.send("Performance.enable");
  const metrics = async () => {
    const { metrics } = await session.send("Performance.getMetrics");
    return Object.fromEntries(metrics.map(({ name, value }) => [name, value]));
  };
  const before = await metrics();

  // Exercise repeated scroll reversals at the section boundary with the cursor parked.
  await page.evaluate(async (target) => {
    for (const delta of [-160, -80, 0, 80, 160, 80, 0]) {
      window.scrollTo({ top: target + delta, behavior: "instant" });
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
    }
  }, top);
  const after = await metrics();
  console.log("Experience scroll reversals", {
    layouts: after.LayoutCount - before.LayoutCount,
    layoutMilliseconds: (after.LayoutDuration - before.LayoutDuration) * 1000,
    styleMilliseconds:
      (after.RecalcStyleDuration - before.RecalcStyleDuration) * 1000,
  });
  await session.detach();
  expect(
    await page.evaluate(
      ({ x, y }) =>
        document
          .elementFromPoint(x, y)
          ?.closest("[data-experience]")
          ?.getAttribute("data-experience"),
      { x, y },
    ),
  ).toBe("ucf-ai");

  // A browser can report a new hit target when only the page moved.
  await ucf.dispatchEvent("pointerover", {
    pointerType: "mouse",
    clientX: x,
    clientY: y,
  });
  await expect(bny).toHaveAttribute("open", "");
  await expect(ucf).not.toHaveAttribute("open");
  await expect(section.locator("[data-panel-animated]")).toHaveCount(0);

  // Incidental pointer motion during a scroll must not start a panel resize.
  await page.evaluate(
    ({ x, y }) => {
      const panel = document.elementFromPoint(x, y)!.closest("details")!;
      panel.dispatchEvent(
        new PointerEvent("pointermove", {
          bubbles: true,
          pointerType: "mouse",
          clientX: x,
          clientY: y,
        }),
      );
      window.scrollBy({ top: -16, behavior: "instant" });
    },
    { x, y },
  );
  await page.waitForTimeout(150);
  await expect(bny).toHaveAttribute("open", "");
  await expect(section.locator("[data-panel-animated]")).toHaveCount(0);
  await page.mouse.move(x + 6, y);
  await expect(ucf).toHaveAttribute("open", "");
  await expect(ucf).toHaveAttribute("data-panel-animated", "");
});

test("experience accordion expands on hover and preserves keyboard access", async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (keyframes, options) {
      if (
        this.hasAttribute("data-experience") &&
        Array.isArray(keyframes) &&
        keyframes.some((keyframe) => keyframe && "scale" in keyframe)
      ) {
        this.setAttribute(
          "data-resize-motion",
          String(typeof options === "object" ? options.duration : options),
        );
      }
      return animate.call(this, keyframes, options);
    };
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  const section = page.getByRole("region", { name: "What has shaped me" });
  const bny = section.locator('[data-experience="bny"]');
  const ucf = section.locator('[data-experience="ucf-ai"]');
  const knightHacks = section.locator(
    '[data-experience="knight-hacks-outreach-director"]',
  );

  await section.scrollIntoViewIfNeeded();
  await expect(bny).toHaveAttribute("open", "");
  const collapsedWidth = (await ucf.boundingBox())!.width;
  const sectionHeight = (await section.boundingBox())!.height;

  await ucf.hover({ position: { x: 48, y: 100 } });
  await expect(ucf).toHaveAttribute("open", "");
  await expect(ucf).toHaveAttribute("data-resize-motion", "260");
  await expect(bny).not.toHaveAttribute("open");
  await expect
    .poll(async () => (await ucf.boundingBox())!.width)
    .toBeGreaterThan(collapsedWidth * 1.75);
  expect((await section.boundingBox())!.height).toBe(sectionHeight);
  await expect(
    ucf.getByRole("link", { name: "Explore the research" }),
  ).toHaveAttribute("href", "/experiences#ucf-ai");
  await section.screenshot({
    path: testInfo.outputPath("experience-accordion-hover.png"),
    animations: "disabled",
  });

  await ucf.locator("summary").click();
  await expect(ucf).toHaveAttribute("open", "");

  const ucfLink = ucf.getByRole("link", { name: "Explore the research" });
  await page.keyboard.press("Tab");
  await ucfLink.focus();
  await knightHacks.hover({ position: { x: 48, y: 100 } });
  await expect(ucfLink).toBeFocused();
  await expect(ucf).toHaveAttribute("open", "");

  await knightHacks.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(knightHacks).toHaveAttribute("open", "");
  await expect(ucf).not.toHaveAttribute("open");
  await expect(knightHacks.locator("summary")).toContainText(
    "Outreach Director",
  );
  for (const [role, slug] of [
    ["Outreach Director", "knight-hacks-outreach-director"],
    ["Mentor", "knight-hacks-mentor"],
    ["Outreach Member", "knight-hacks"],
  ]) {
    await expect(
      knightHacks.getByRole("link", { name: role, exact: true }),
    ).toHaveAttribute("href", `/experiences#${slug}`);
  }
  await page.keyboard.press("Tab");
  await expect(
    knightHacks.getByRole("link", { name: "Outreach Director" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/experiences#knight-hacks-outreach-director$/);
});

test("the experience accordion opens on touch without JavaScript", async ({
  browser,
}, testInfo) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
  });
  try {
    const page = await context.newPage();
    await page.goto("/");
    const section = page.getByRole("region", { name: "What has shaped me" });
    const bny = section.locator('[data-experience="bny"]');
    const knightHacks = section.locator(
      '[data-experience="knight-hacks-outreach-director"]',
    );
    const trigger = knightHacks.locator("summary");
    const collapsedHeight = (await trigger.boundingBox())!.height;

    await trigger.tap();
    await expect(knightHacks).toHaveAttribute("open", "");
    await expect(bny).not.toHaveAttribute("open");
    await expect(trigger).toHaveCSS("transition-duration", "0s");
    expect((await trigger.boundingBox())!.height).toBeGreaterThan(
      collapsedHeight,
    );
    await section.screenshot({
      path: testInfo.outputPath("experience-accordion-touch.png"),
    });

    await knightHacks.getByRole("link", { name: "Outreach Director" }).tap();
    await expect(page).toHaveURL(
      /\/experiences#knight-hacks-outreach-director$/,
    );
  } finally {
    await context.close();
  }
});

for (const width of [1280, 390]) {
  test(`scrolling through featured projects at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 850 });
    const prefetches = new Set<string>();
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (
        /^\/projects\/(recall|permanence|greghouse)$/.test(url.pathname) &&
        request.headers().rsc === "1"
      )
        prefetches.add(url.pathname);
    });
    await page.goto("/");
    await expect(page.locator("[data-motion]")).toHaveAttribute(
      "data-motion",
      "playing",
    );
    await page.evaluate(() => document.fonts.ready);
    const stage = page.locator("[data-project-stage]");
    const stats = await stage.evaluate(async (element) => {
      const top =
        element.getBoundingClientRect().top + scrollY - innerHeight / 2;
      const intervals: number[] = [];
      let previous = 0;
      let start: number | undefined;
      await new Promise<void>((resolve) => {
        function step(now: number) {
          start ??= now;
          if (previous) intervals.push(now - previous);
          previous = now;
          const elapsed = now - start;
          // Enter the stage and reverse scroll twice while the projects are revealing.
          window.scrollTo({
            top: top + Math.sin(elapsed / 180) * 120,
            behavior: "instant",
          });
          if (elapsed < 1800) requestAnimationFrame(step);
          else resolve();
        }
        requestAnimationFrame(step);
      });
      intervals.sort((a, b) => a - b);
      return {
        p95FrameMs: intervals[Math.floor(intervals.length * 0.95)],
        framesOver50ms: intervals.filter((ms) => ms > 50).length,
      };
    });
    console.log("Featured project scroll sample", {
      width,
      ...stats,
      prefetchedProjects: [...prefetches].sort(),
    });
    expect([...prefetches]).toEqual([]);
    await expect(stage.locator("[data-hovered]")).toHaveCount(0);
    await expect(stage.locator("[data-project]")).toHaveCount(3);
  });
}
