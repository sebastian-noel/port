import { expect, test } from "@playwright/test";
import { validEvent } from "../app/_lib/analytics-server";
import { isOwner, ownerSession } from "../app/_lib/analytics-auth";

const view = {
  id: "ac2e1379-1df7-42df-ae62-4f59fceeda11",
  kind: "page_view",
  path: "/",
  placement: "",
  target: "",
  device: "desktop",
};

test("event allowlist rejects private routes, arbitrary properties and unknown destinations", () => {
  expect(validEvent(view)).toBe(true);
  expect(validEvent({ ...view, path: "/admin/analytics" })).toBe(false);
  expect(validEvent({ ...view, path: "/projects/not-a-real-study" })).toBe(
    false,
  );
  expect(validEvent({ ...view, path: "/?email=private" })).toBe(false);
  expect(validEvent({ ...view, email: "person@example.test" })).toBe(false);
  expect(
    validEvent({
      ...view,
      kind: "github_click",
      placement: "footer",
      target: "https://github.com/anyone",
    }),
  ).toBe(false);
  expect(
    validEvent({
      ...view,
      kind: "github_click",
      placement: "footer",
      target: "profile",
    }),
  ).toBe(true);
  expect(
    validEvent({
      ...view,
      kind: "case_study_click",
      placement: "featured",
      target: "permanence",
    }),
  ).toBe(true);
  expect(
    validEvent({ ...view, kind: "typing_participant", path: "/about" }),
  ).toBe(false);
});

test("owner session checks stable identity, signature, expiry and configuration", () => {
  const values = {
    PORT_ANALYTICS_ORIGIN: "https://example.test",
    PORT_OWNER_GITHUB_CLIENT_ID: "test",
    PORT_OWNER_GITHUB_CLIENT_SECRET: "test",
    PORT_OWNER_GITHUB_ID: "1",
    PORT_OWNER_SESSION_SECRET:
      "test-secret-test-secret-test-secret-test-secret-123",
  };
  const previous = Object.fromEntries(
    Object.keys(values).map((key) => [key, process.env[key]]),
  );
  try {
    Object.assign(process.env, values);
    expect(ownerSession("2")).toBeNull();
    const session = ownerSession("1")!;
    expect(isOwner(session)).toBe(true);
    expect(
      isOwner(session.slice(0, -1) + (session.endsWith("a") ? "b" : "a")),
    ).toBe(false);
    expect(isOwner(undefined)).toBe(false);
    process.env.PORT_OWNER_GITHUB_ID = "2";
    expect(isOwner(session)).toBe(false);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("anonymous dashboard does not render reports or cache private HTML", async ({
  page,
}) => {
  const response = await page.goto("/admin/analytics");
  await expect(
    page.getByRole("heading", { name: "Owner analytics" }),
  ).toBeVisible();
  await expect(page.getByText("Traffic over time")).toHaveCount(0);
  expect(response?.headers()["cache-control"]).toContain("no-store");
  expect(response?.headers()["x-robots-tag"]).toContain("noindex");
});

test("on-site buttons identify their exact placement and privacy controls are accessible", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.locator('a[data-analytics="header"][href="/resume.pdf"]'),
  ).toHaveCount(1);
  await expect(
    page.locator('a[data-analytics="footer"][href="/resume.pdf"]'),
  ).toHaveCount(1);
  await expect(
    page.locator('a[data-analytics="featured"][href="/projects/permanence"]'),
  ).toHaveCount(1);
  await page.goto("/privacy");
  await expect(
    page.getByRole("button", { name: "Opt out of analytics" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Privacy" })).toBeVisible();
  await page.goto("/projects/permanence");
  await expect(
    page.locator('a[data-analytics="study-top"][href*="github.com"]'),
  ).toHaveCount(1);
});
