import { NextRequest } from "next/server";
import { analyticsPreference } from "../../_lib/analytics-contract";
import {
  analyticsCollecting,
  analyticsOrigin,
  analyticsRpc,
  countryPermitted,
  validEvent,
} from "../../_lib/analytics-server";

export const dynamic = "force-dynamic";

function empty(status = 204) {
  return new Response(null, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function eligible(request: NextRequest) {
  return (
    analyticsCollecting() &&
    request.headers.get("host") === new URL(analyticsOrigin()!).host &&
    countryPermitted(request.headers.get("x-vercel-ip-country")) &&
    request.cookies.get(analyticsPreference)?.value !== "1" &&
    request.headers.get("sec-gpc") !== "1" &&
    request.headers.get("dnt") !== "1"
  );
}

export function GET(request: NextRequest) {
  return Response.json(
    {
      allowed:
        request.headers.get("sec-fetch-site") === "same-origin" &&
        eligible(request),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(request: NextRequest) {
  if (!eligible(request)) return empty();
  if (
    request.headers.get("origin") !== analyticsOrigin() ||
    request.headers.get("sec-fetch-site") !== "same-origin"
  )
    return empty(403);
  if (
    /bot|crawler|spider|headless|playwright/i.test(
      request.headers.get("user-agent") ?? "",
    )
  )
    return empty();
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return empty(415);
  // Limit the actual stream, not only the caller-supplied length.
  const reader = request.body?.getReader();
  if (!reader) return empty(400);
  const decoder = new TextDecoder();
  let body = "",
    size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8192) {
        await reader.cancel();
        return empty(413);
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    const events: unknown = JSON.parse(body);
    if (
      !Array.isArray(events) ||
      events.length < 1 ||
      events.length > 12 ||
      !events.every(validEvent)
    )
      return empty(400);
    await analyticsRpc("port_analytics_record", { events });
    return empty();
  } catch {
    return empty(503);
  }
}
