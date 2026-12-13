"use client";

import { useEffect, useState } from "react";
import { analyticsPreference } from "../_lib/analytics-contract";
import { optedOut } from "../_lib/analytics-client";

export function AnalyticsPreference() {
  const [forced, setForced] = useState(false);
  const [disabled, setDisabled] = useState<boolean | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      setDisabled(optedOut());
      setForced(
        navigator.doNotTrack === "1" ||
          !!(navigator as Navigator & { globalPrivacyControl?: boolean })
            .globalPrivacyControl,
      );
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div>
      <p role="status">
        {disabled === null
          ? "Checking your preference…"
          : disabled
            ? "Analytics is disabled in this browser."
            : "Analytics is allowed in this browser."}
      </p>
      {!forced && (
        <button
          disabled={disabled === null}
          onClick={() => {
            document.cookie =
              analyticsPreference +
              (disabled ? "=; Max-Age=0" : "=1; Max-Age=31536000") +
              "; Path=/; SameSite=Lax; Secure";
            setDisabled(optedOut());
          }}
        >
          {disabled ? "Allow anonymous counts" : "Opt out of analytics"}
        </button>
      )}
    </div>
  );
}
