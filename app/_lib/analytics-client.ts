"use client";

import {
  analyticsEnabled,
  analyticsPreference,
  publicPath,
  type AnalyticsEvent,
  type EventKind,
} from "./analytics-contract";

let participated = false;
let eligibility: Promise<boolean> | undefined;

function checkEligibility() {
  eligibility ??= fetch("/api/analytics", {
    cache: "no-store",
    credentials: "same-origin",
    signal: AbortSignal.timeout(4000),
  })
    .then(
      async (response) =>
        response.ok && (await response.json()).allowed === true,
    )
    .catch(() => false);
  return eligibility;
}
let queue: AnalyticsEvent[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

export function optedOut() {
  try {
    return (
      navigator.doNotTrack === "1" ||
      (navigator as Navigator & { globalPrivacyControl?: boolean })
        .globalPrivacyControl === true ||
      document.cookie
        .split(";")
        .some((part) => part.trim() === analyticsPreference + "=1")
    );
  } catch {
    return true;
  }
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
  const path = window.location.pathname;
  if (!publicPath(path) || optedOut()) return;
  // Check deployment and jurisdiction eligibility once per loaded document before collecting.
  try {
    void checkEligibility()
      .then((allowed) => {
        if (!allowed || optedOut()) return;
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
        if (placement || queue.length >= 12) flushAnalytics();
        else timer ??= setTimeout(flushAnalytics, 1200);
      })
      .catch(() => {});
  } catch {
    // Older or restricted browser APIs must never affect the interaction.
  }
}

export function trackTypingStart() {
  track("typing_start");
  if (!participated) {
    participated = true;
    track("typing_participant");
  }
}
