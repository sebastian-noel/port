export const analyticsPreference = "port_analytics_optout";
export const analyticsEnabled =
  process.env.NEXT_PUBLIC_PORT_ANALYTICS_ENABLED === "true";

export type EventKind =
  | "page_view"
  | "resume_click"
  | "github_click"
  | "linkedin_click"
  | "case_study_click"
  | "typing_start"
  | "typing_participant"
  | "typing_complete";

export type AnalyticsEvent = {
  id: string;
  kind: EventKind;
  path: string;
  placement: string;
  target: string;
  device: "mobile" | "desktop";
};

export function linkKind(href: string): EventKind | null {
  if (href === "/resume.pdf") return "resume_click";
  if (/^\/projects\/[a-z0-9-]+$/.test(href)) return "case_study_click";
  if (/^https:\/\/github\.com\//i.test(href)) return "github_click";
  if (/^https:\/\/(www\.)?linkedin\.com\//i.test(href)) return "linkedin_click";
  return null;
}

export function publicPath(path: string) {
  return /^\/(?:about|resume|experiences|projects(?:\/[a-z0-9-]+)?|privacy)?$/.test(
    path,
  );
}
