import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";

export const sessionCookie = "port_typing_session";
export const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class RankedError extends Error {
  constructor(
    public code: string,
    public status = 503,
  ) {
    super(code);
  }
}

function config() {
  const url = process.env.TYPING_SUPABASE_URL;
  const key = process.env.TYPING_SUPABASE_SERVICE_KEY;
  const secret = process.env.TYPING_SESSION_SECRET;
  if (!url || !key || !secret || secret.length < 32)
    throw new RankedError("unavailable");
  const parsed = new URL(url);
  if (
    parsed.protocol !== "https:" &&
    !(process.env.NODE_ENV !== "production" && parsed.hostname === "127.0.0.1")
  )
    throw new RankedError("unavailable");
  return { url: parsed.origin, key, secret };
}

function digest(value: string) {
  return createHmac("sha256", config().secret).update(value).digest("hex");
}

export function sessionToken(request: NextRequest) {
  const token = request.cookies.get(sessionCookie)?.value;
  if (!token || !/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(token)) return null;
  const [id, signature] = token.split(".");
  return timingSafeEqual(
    Buffer.from(signature, "hex"),
    Buffer.from(digest("session:" + id), "hex"),
  )
    ? token
    : null;
}

export function createSession() {
  const id = randomBytes(32).toString("hex");
  return id + "." + digest("session:" + id);
}

export function sessionDigest(token: string) {
  return digest("database:" + token.split(".")[0]);
}

export function networkDigest(request: NextRequest) {
  // The deployment proxy supplies this address; no raw network identifier is stored.
  const network =
    request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  return digest("network:" + network);
}

export function checkOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  // Next can internally normalize the URL to localhost; the proxy preserves the requested host.
  const host = request.headers.get("host");
  const proto =
    request.headers.get("x-forwarded-proto") ??
    request.nextUrl.protocol.replace(":", "");
  if (
    !origin ||
    !host ||
    !["http", "https"].includes(proto) ||
    origin !== proto + "://" + host
  )
    throw new RankedError("origin_rejected", 403);
}

const errors: Record<string, number> = {
  attempt_not_found: 404,
  rate_limited: 429,
  ranked_starts_paused: 503,
  ranked_passages_unavailable: 503,
  batch_conflict: 409,
  batch_sequence_gap: 409,
  batch_outside_attempt_window: 409,
  replay_revision_conflict: 409,
  invalid_input_batch: 400,
  invalid_input_edit: 400,
  invalid_initials: 400,
  invalid_start_request: 400,
  result_outside_attempt_window: 409,
  claim_conflict: 409,
};

export async function typingRpc<T>(
  name: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const { url, key } = config();
  const response = await fetch(url + "/rest/v1/rpc/" + name, {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
    headers: {
      apikey: key,
      ...(key.startsWith("eyJ") ? { Authorization: "Bearer " + key } : {}),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const code =
      typeof error?.message === "string" && error.message in errors
        ? error.message
        : "unavailable";
    throw new RankedError(code, errors[code] ?? 503);
  }
  return response.json() as Promise<T>;
}

// A prepared passage is bound to the signed browser session, not chosen by the client.
export function passageTicket(
  session: string,
  rule: number,
  passageId: string,
  requestId: string,
) {
  const payload = Buffer.from(
    JSON.stringify([rule, passageId, requestId]),
  ).toString("base64url");
  return payload + "." + digest("passage:" + session + ":" + payload);
}

export function readPassageTicket(
  session: string,
  ticket: unknown,
  requestId: string,
): [number, string] {
  if (
    typeof ticket !== "string" ||
    !/^[A-Za-z0-9_-]{1,256}\.[a-f0-9]{64}$/.test(ticket)
  )
    throw new RankedError("invalid_request", 400);
  const [payload, signature] = ticket.split(".");
  if (
    !timingSafeEqual(
      Buffer.from(signature, "hex"),
      Buffer.from(digest("passage:" + session + ":" + payload), "hex"),
    )
  )
    throw new RankedError("invalid_request", 400);
  const [rule, passage, assignedRequest] = JSON.parse(
    Buffer.from(payload, "base64url").toString(),
  );
  if (assignedRequest !== requestId)
    throw new RankedError("invalid_request", 400);
  return [rule, passage];
}
