import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  type LiveTypingState,
  type RankedAttempt,
  type RankedResult,
} from "../../../_lib/ranked-typing-contract";
import {
  type RankedReplaySnapshot,
  verifyReplaySnapshot,
} from "../../../_lib/ranked-typing-replay";
import {
  checkOrigin,
  createSession,
  networkDigest,
  passageTicket,
  readPassageTicket,
  RankedError,
  sessionCookie,
  sessionDigest,
  sessionToken,
  typingRpc,
  uuidPattern,
} from "../../../_lib/ranked-typing-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function failure(error: unknown) {
  return error instanceof RankedError
    ? json({ error: error.code }, error.status)
    : json({ error: "unavailable" }, 503);
}

async function state() {
  return typingRpc<LiveTypingState>("typing_live_state");
}

async function optionalState() {
  try {
    return await state();
  } catch {
    return null;
  }
}

async function result(args: Record<string, unknown>) {
  const rows = await typingRpc<RankedResult[]>("typing_result", args);
  if (!rows[0]) throw new RankedError("attempt_not_found", 404);
  return rows[0];
}

type Context = { params: Promise<{ action: string }> };

export async function GET(request: NextRequest, context: Context) {
  if ((await context.params).action !== "state")
    return json({ error: "not_found" }, 404);
  try {
    const existing = sessionToken(request);
    const response = json(await state());
    if (!existing)
      response.cookies.set(sessionCookie, createSession(), {
        httpOnly: true,
        sameSite: "lax",
        secure: request.nextUrl.protocol === "https:",
        path: "/api/typing",
        maxAge: 60 * 60 * 24 * 30,
      });
    return response;
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: NextRequest, context: Context) {
  try {
    checkOrigin(request);
    const token = sessionToken(request);
    if (!token) throw new RankedError("session_required", 403);
    const length = Number(request.headers.get("content-length") ?? 0);
    if (
      length > 20000 ||
      !request.headers.get("content-type")?.startsWith("application/json")
    )
      throw new RankedError("invalid_request", 400);
    const reader = request.body?.getReader();
    if (!reader) throw new RankedError("invalid_request", 400);
    const decoder = new TextDecoder();
    let raw = "",
      size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 20000) {
        await reader.cancel();
        throw new RankedError("invalid_request", 400);
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      throw new RankedError("invalid_request", 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new RankedError("invalid_request", 400);
    const action = (await context.params).action;
    const digest = sessionDigest(token);
    if (action === "prepare") {
      const [prompt] = await typingRpc<
        { rule_version: number; passage_id: string; passage: string }[]
      >("typing_prepare", { p_session_digest: digest });
      if (!prompt) throw new RankedError("ranked_starts_paused");
      const requestId = randomUUID();
      return json({
        passage: prompt.passage,
        requestId,
        ticket: passageTicket(
          digest,
          prompt.rule_version,
          prompt.passage_id,
          requestId,
        ),
      });
    }
    if (action === "start") {
      if (
        typeof body.requestId !== "string" ||
        !uuidPattern.test(body.requestId)
      )
        throw new RankedError("invalid_request", 400);
      const [rule, passageId] = readPassageTicket(
        digest,
        body.ticket,
        body.requestId,
      );
      const rows = await typingRpc<RankedAttempt[]>(
        "typing_ranked_start_prepared",
        {
          p_rule_version: rule,
          p_passage_id: passageId,
          p_session_digest: digest,
          p_request_id: body.requestId,
          p_network_digest: networkDigest(request),
        },
      );
      const latest = await optionalState();
      return json({ attempt: rows[0], serverNow: Date.now(), state: latest });
    }
    if (typeof body.attemptId !== "string" || !uuidPattern.test(body.attemptId))
      throw new RankedError("invalid_request", 400);
    const args = { p_session_digest: digest, p_attempt_id: body.attemptId };
    if (action === "batch") {
      if (
        !Number.isInteger(body.sequence) ||
        body.sequence < 1 ||
        body.sequence > 32 ||
        !Array.isArray(body.edits) ||
        body.edits.length < 1 ||
        body.edits.length > 64
      )
        throw new RankedError("invalid_input_batch", 400);
      const receipt = await typingRpc<string>("typing_record_batch", {
        ...args,
        p_sequence: body.sequence,
        p_edits: body.edits,
      });
      return json({ receipt });
    }
    if (action === "finish") {
      let outcome = await result(args);
      if (outcome.status === "pending") {
        const rows = await typingRpc<RankedReplaySnapshot[]>(
          "typing_read_replay",
          args,
        );
        const verified = rows[0] && verifyReplaySnapshot(rows[0]);
        if (!verified) throw new RankedError("invalid_replay", 422);
        await typingRpc("typing_settle_replay", {
          ...args,
          p_last_sequence: verified.lastSequence,
          p_elapsed_ms: verified.elapsedMs,
          p_credited_characters: verified.creditedCharacters,
          p_correct_keys: verified.correctKeys,
          p_total_keys: verified.totalKeys,
        });
        outcome = await result(args);
      }
      return json({ result: outcome, state: await optionalState() });
    }
    if (action === "abandon") {
      await typingRpc("typing_abandon", args);
      return json({ result: await result(args), state: await optionalState() });
    }
    if (action === "claim") {
      if (
        typeof body.initials !== "string" ||
        !/^[A-Z]{2}$/.test(body.initials)
      )
        throw new RankedError("invalid_initials", 400);
      const claim = await typingRpc<string>("typing_claim", {
        ...args,
        p_initials: body.initials,
      });
      return json({ claim, state: await optionalState() });
    }
    return json({ error: "not_found" }, 404);
  } catch (error) {
    return failure(error);
  }
}
