import { collectionEntries } from "../_content/entries";
import {
  linkKind,
  publicPath,
  type AnalyticsEvent,
} from "./analytics-contract";
import { site } from "./site";

export function analyticsOrigin() {
  const value = process.env.PORT_ANALYTICS_ORIGIN;
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.origin === value ? value : null;
  } catch {
    return null;
  }
}

export function permittedCountries() {
  return (process.env.PORT_ANALYTICS_ALLOWED_COUNTRIES ?? "")
    .split(",")
    .map((country) => country.trim())
    .filter((country) => /^[A-Z]{2}$/.test(country));
}

export function analyticsCollecting() {
  return (
    process.env.PORT_ANALYTICS_ENABLED === "true" &&
    !!analyticsOrigin() &&
    permittedCountries().length > 0
  );
}

export function countryPermitted(country: string | null) {
  // Use the hosting proxy's coarse country solely to limit collection; never store it.
  return !!country && permittedCountries().includes(country);
}

export function validEvent(input: unknown): input is AnalyticsEvent {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false;
  const e = input as AnalyticsEvent;
  if (
    Object.keys(input).length !== 6 ||
    typeof e.id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      e.id,
    ) ||
    typeof e.path !== "string" ||
    !publicPath(e.path) ||
    !["mobile", "desktop"].includes(e.device) ||
    typeof e.placement !== "string" ||
    typeof e.target !== "string"
  )
    return false;
  const projects = collectionEntries("projects").filter(
    (entry) => !entry.placeholder,
  );
  const project = projects.find(
    (entry) => e.path === "/projects/" + entry.slug,
  );
  if (e.path.startsWith("/projects/") && !project) return false;
  if (e.kind === "page_view") return e.placement === "" && e.target === "";
  if (
    ["typing_start", "typing_participant", "typing_complete"].includes(e.kind)
  )
    return e.path === "/" && e.placement === "" && e.target === "";
  if (e.kind === "case_study_click")
    return (
      projects.some((entry) => entry.slug === e.target) &&
      ((e.path === "/" && e.placement === "featured") ||
        (e.path === "/projects" && e.placement === "catalog"))
    );
  if (
    ["header", "footer", "mobile-menu"].includes(e.placement) ||
    (e.path === "/about" && e.placement === "about") ||
    (e.path === "/resume" && e.placement === "resume-page")
  ) {
    if (e.kind === "resume_click")
      return e.target === "pdf" && e.placement !== "about";
    return (
      e.target === "profile" &&
      e.placement !== "resume-page" &&
      site.profiles.some((profile) => linkKind(profile.href) === e.kind)
    );
  }
  if (
    project &&
    ["study-top", "study-bottom", "study-team"].includes(e.placement)
  ) {
    if (!/^\d{1,2}$/.test(e.target)) return false;
    const index = Number(e.target);
    const href =
      e.placement === "study-team"
        ? project.teamProfiles?.find(
            (profile) => profile.name === project.team?.[index],
          )?.href
        : project.links[index]?.href;
    return !!href && linkKind(href) === e.kind;
  }
  if (e.path === "/experiences" && e.placement === "experience-resource") {
    const match = /^([a-z0-9-]+):(\d{1,2})$/.exec(e.target);
    const href =
      match &&
      collectionEntries("experiences").find((entry) => entry.slug === match[1])
        ?.links[Number(match[2])]?.href;
    return !!href && linkKind(href) === e.kind;
  }
  return false;
}

export async function analyticsRpc<T>(
  name: string,
  args: Record<string, unknown>,
): Promise<T> {
  // Rehearsal shares the existing Supabase project, with separate schemas and RPCs.
  const shared =
    analyticsOrigin() === "https://port-rehearsal.vercel.app" &&
    !process.env.ANALYTICS_SUPABASE_URL &&
    !process.env.ANALYTICS_SUPABASE_SERVICE_KEY;
  const url = shared
    ? process.env.TYPING_SUPABASE_URL
    : process.env.ANALYTICS_SUPABASE_URL;
  const key = shared
    ? process.env.TYPING_SUPABASE_SERVICE_KEY
    : process.env.ANALYTICS_SUPABASE_SERVICE_KEY;
  if (!url || !key || new URL(url).protocol !== "https:")
    throw new Error("Analytics unavailable");
  const response = await fetch(new URL("/rest/v1/rpc/" + name, url), {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(4000),
    headers: {
      apikey: key,
      ...(key.startsWith("eyJ") ? { Authorization: "Bearer " + key } : {}),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  if (!response.ok) throw new Error("Analytics unavailable");
  return response.json() as Promise<T>;
}
