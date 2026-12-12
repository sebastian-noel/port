"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import {
  analyticsEnabled,
  linkKind,
  publicPath,
} from "../_lib/analytics-contract";
import { flushAnalytics, track } from "../_lib/analytics-client";

let lastPath: string | null = null;

export function Analytics() {
  const path = usePathname();
  useEffect(() => {
    if (!analyticsEnabled) return;
    if (path !== lastPath && publicPath(path)) track("page_view");
    lastPath = path;
  }, [path]);

  useEffect(() => {
    if (!analyticsEnabled) return;
    function click(event: MouseEvent) {
      if (!event.isTrusted || (event.type === "auxclick" && event.button !== 1))
        return;
      const anchor = (event.target as Element | null)?.closest?.(
        "a[data-analytics]",
      );
      if (!anchor) return;
      const href = anchor.getAttribute("href") ?? "";
      const kind = linkKind(href);
      if (!kind) return;
      const target =
        anchor.getAttribute("data-analytics-target") ??
        (kind === "case_study_click" ? href.slice(10) : "profile");
      track(kind, anchor.getAttribute("data-analytics") ?? "", target);
      flushAnalytics();
    }
    function visibility() {
      if (document.visibilityState === "hidden") flushAnalytics();
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted && publicPath(location.pathname)) track("page_view");
    }
    document.addEventListener("click", click, true);
    document.addEventListener("auxclick", click, true);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", flushAnalytics);
    window.addEventListener("pageshow", restore);
    return () => {
      document.removeEventListener("click", click, true);
      document.removeEventListener("auxclick", click, true);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", flushAnalytics);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  return null;
}
