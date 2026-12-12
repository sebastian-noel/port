"use client";

import {
  analyticsEnabled,
  analyticsPreference,
  publicPath,
  type AnalyticsEvent,
  type EventKind,
} from "./analytics-contract";

let participated = false;
let queue: AnalyticsEvent[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

export function optedOut() {
  return (
    navigator.doNotTrack === "1" ||
    (navigator as Navigator & { globalPrivacyControl?: boolean })
      .globalPrivacyControl === true ||
    document.cookie
      .split(";")
      .some((part) => part.trim() === analyticsPreference + "=1")
  );
}

export function flushAnalytics() {
  clearTimeout(timer);
  timer = undefined;
  const events = queue;
  queue = [];
  try {
    if (!events.length || optedOut()) return;
    const body = JSON.stringify(events);
    // Never wait for an analytics request before navigating or updating the game.
    if (
      navigator.sendBeacon?.(
        "/api/analytics",
        new Blob([body], { type: "application/json" }),
      )
    )
      return;
    void fetch("/api/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Navigation still succeeds if beacons are blocked.
  }
}

export function track(kind: EventKind, placement = "", target = "") {
  if (!analyticsEnabled || typeof window === "undefined") return;
  try {
    const path = window.location.pathname;
    if (!publicPath(path) || optedOut()) return;
    queue.push({
      id: crypto.randomUUID(),
      kind,
      path,
      placement,
      target,
      device: window.matchMedia("(max-width: 767px)").matches
        ? "mobile"
        : "desktop",
    });
    if (queue.length >= 12) flushAnalytics();
    else timer ??= setTimeout(flushAnalytics, 1200);
  } catch {
    // Blocked or unavailable browser APIs are not a user-facing error.
  }
}

export function trackTypingStart() {
  track("typing_start");
  if (!participated) {
    participated = true;
    track("typing_participant");
  }
}
