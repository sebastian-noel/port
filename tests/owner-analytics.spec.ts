import { NextRequest } from "next/server";
import { GET, POST } from "../app/api/analytics/auth/[action]/route";
import { ownerCookie, stateCookie } from "../app/_lib/analytics-auth";
import { expect, test } from "@playwright/test";
import { countryPermitted, validEvent } from "../app/_lib/analytics-server";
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
  for (const kind of ["typing_start", "typing_participant", "typing_complete"])
    expect(validEvent({ ...view, kind })).toBe(false);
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
  const response = await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "Owner analytics" }),
  ).toBeVisible();
  await expect(page.getByText("Traffic over time")).toHaveCount(0);
  await expect(page.locator(".site-header,.footer-band")).toHaveCount(0);
  await expect(page.getByText(/PORT \/ PRIVATE/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /View site/ })).toBeVisible();
  await page.goto("/admin/analytics");
  await expect(page).toHaveURL(/\/admin$/);
  expect(response?.headers()["cache-control"]).toContain("no-store");
  expect(response?.headers()["referrer-policy"]).toBe("same-origin");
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
  await expect(page.locator('.site-footer a[href="/privacy"] svg')).toHaveCount(
    1,
  );
  await page.goto("/privacy");
  await expect(
    page.getByRole("button", { name: "Opt out of analytics" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Privacy" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "sebastian@snoel.dev" }).first(),
  ).toHaveAttribute("href", "mailto:sebastian@snoel.dev");
  await page.goto("/projects/permanence");
  await expect(
    page.locator('a[data-analytics="study-top"][href*="github.com"]'),
  ).toHaveCount(1);
});

test("country allowlist denies unapproved and missing countries", () => {
  const old = process.env.PORT_ANALYTICS_ALLOWED_COUNTRIES;
  try {
    process.env.PORT_ANALYTICS_ALLOWED_COUNTRIES = "US";
    expect(countryPermitted("US")).toBe(true);
    expect(countryPermitted("DE")).toBe(false);
    expect(countryPermitted(null)).toBe(false);
  } finally {
    if (old === undefined) delete process.env.PORT_ANALYTICS_ALLOWED_COUNTRIES;
    else process.env.PORT_ANALYTICS_ALLOWED_COUNTRIES = old;
  }
});

test("collector failure does not block links and opt-out suppresses beacons", async ({
  page,
}) => {
  test.skip(
    process.env.NEXT_PUBLIC_PORT_ANALYTICS_ENABLED !== "true",
    "analytics client enabled only in isolated CI",
  );
  const observed: unknown[][] = [];
  await page.route("**/api/analytics", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ json: { allowed: true } });
      return;
    }
    observed.push(route.request().postDataJSON());
    await route.abort();
  });
  await page.goto("/");
  await expect
    .poll(() =>
      observed
        .flat()
        .some((event) => (event as typeof view).kind === "page_view"),
    )
    .toBe(true);
  await page
    .getByRole("link", { name: "Projects", exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect
    .poll(() =>
      observed
        .flat()
        .some((event) => (event as typeof view).path === "/projects"),
    )
    .toBe(true);
  await page
    .locator('a[data-analytics="catalog"][href="/projects/permanence"]')
    .click();
  await expect(page).toHaveURL(/\/projects\/permanence$/);
  await expect
    .poll(() =>
      observed
        .flat()
        .some((event) => (event as typeof view).kind === "case_study_click"),
    )
    .toBe(true);
  await page.goto("/privacy");
  await page.getByRole("button", { name: "Opt out of analytics" }).click();
  await expect(
    page.getByText("Analytics is disabled in this browser."),
  ).toBeVisible();
  await page.waitForTimeout(1500);
  const before = observed.length;
  await page.goto("/about");
  await page.waitForTimeout(1500);
  expect(observed.length).toBe(before);
});

test("GitHub callback issues a private cookie only for the configured owner", async () => {
  const origin = "https://example.test";
  const oldEnv = process.env;
  const oldFetch = globalThis.fetch;
  try {
    process.env = {
      ...oldEnv,
      PORT_ANALYTICS_ORIGIN: origin,
      PORT_OWNER_GITHUB_CLIENT_ID: "fixture",
      PORT_OWNER_GITHUB_CLIENT_SECRET: "fixture",
      PORT_OWNER_GITHUB_ID: "42",
      PORT_OWNER_SESSION_SECRET: "x".repeat(50),
    };
    const ctx = (action: string) => ({ params: Promise.resolve({ action }) });
    const headers = { host: "example.test" };
    const login = await GET(
      new NextRequest(origin + "/api/analytics/auth/login", { headers }),
      ctx("login"),
    );
    const state = login.headers.get("set-cookie")!.split(";")[0];
    expect(state.startsWith(stateCookie + "=")).toBe(true);
    const query = new URL(login.headers.get("location")!).searchParams;
    expect(query.get("code_challenge_method")).toBe("S256");
    let identity = 43,
      calls = 0;
    globalThis.fetch = async (url) => {
      calls++;
      return Response.json(
        String(url).includes("access_token")
          ? { access_token: "synthetic" }
          : { id: identity },
      );
    };
    const callback = (value: string) =>
      GET(
        new NextRequest(
          origin + "/api/analytics/auth/callback?code=example&state=" + value,
          { headers: { ...headers, cookie: state } },
        ),
        ctx("callback"),
      );
    await callback("incorrect");
    expect(calls).toBe(0);
    const other = await callback(query.get("state")!);
    expect(other.headers.get("set-cookie")).not.toContain(ownerCookie + "=");
    identity = 42;
    const owner = await callback(query.get("state")!);
    expect(owner.headers.get("location")).toBe(origin + "/admin");
    const session = owner.headers
      .getSetCookie()
      .find((value) => value.startsWith(ownerCookie + "="));
    expect(session).toContain("HttpOnly");
    expect(session).toContain("Secure");
    expect(isOwner(session?.split(";")[0].split("=")[1])).toBe(true);
    const logout = await POST(
      new NextRequest(origin + "/api/analytics/auth/logout", {
        method: "POST",
        headers: { ...headers, origin },
      }),
      ctx("logout"),
    );
    expect(logout.headers.get("set-cookie")).toContain("Max-Age=0");
  } finally {
    process.env = oldEnv;
    globalThis.fetch = oldFetch;
  }
});
