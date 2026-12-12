import { NextRequest, NextResponse } from "next/server";
import {
  equal,
  oauthChallenge,
  ownerConfig,
  ownerCookie,
  ownerPath,
  ownerSession,
  stateCookie,
} from "../../../../_lib/analytics-auth";

export const dynamic = "force-dynamic";
const cookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  path: "/",
};

function redirect(url: string) {
  const response = NextResponse.redirect(url, 303);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ action: string }> },
) {
  const config = ownerConfig();
  if (!config || request.headers.get("host") !== new URL(config.origin).host)
    return new Response(null, { status: 404 });
  const { action } = await params;
  if (action === "login") {
    const { verifier, state, challenge } = oauthChallenge();
    const url = new URL("https://github.com/login/oauth/authorize");
    url.search = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.callback,
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
    }).toString();
    const response = redirect(url.toString());
    response.cookies.set(stateCookie, state + "." + verifier, {
      ...cookieOptions,
      maxAge: 600,
    });
    return response;
  }
  if (action !== "callback") return new Response(null, { status: 404 });
  const response = redirect(config.origin + ownerPath);
  response.cookies.set(stateCookie, "", { ...cookieOptions, maxAge: 0 });
  const [state, verifier] = (
    request.cookies.get(stateCookie)?.value ?? ""
  ).split(".");
  const code = request.nextUrl.searchParams.get("code");
  const queryState = request.nextUrl.searchParams.get("state");
  if (!state || !verifier || !code || !queryState || !equal(state, queryState))
    return response;
  try {
    const exchange = await fetch(
      "https://github.com/login/oauth/access_token",
      {
        method: "POST",
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          code,
          redirect_uri: config.callback,
          code_verifier: verifier,
        }),
      },
    );
    const token = (await exchange.json()).access_token;
    if (!exchange.ok || typeof token !== "string") return response;
    const identity = await fetch("https://api.github.com/user", {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
      headers: {
        Authorization: "Bearer " + token,
        Accept: "application/vnd.github+json",
        "User-Agent": "port-owner-analytics",
      },
    });
    if (!identity.ok) return response;
    const id = String((await identity.json()).id);
    const session = ownerSession(id);
    if (session)
      response.cookies.set(ownerCookie, session, {
        ...cookieOptions,
        maxAge: 8 * 60 * 60,
      });
  } catch {
    // No tokens, profile data or provider errors are logged.
  }
  return response;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ action: string }> },
) {
  const config = ownerConfig();
  if (
    !config ||
    (await params).action !== "logout" ||
    request.headers.get("origin") !== config.origin ||
    request.headers.get("host") !== new URL(config.origin).host
  )
    return new Response(null, { status: 403 });
  const response = redirect(config.origin + ownerPath);
  response.cookies.set(ownerCookie, "", { ...cookieOptions, maxAge: 0 });
  return response;
}
