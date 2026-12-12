import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { analyticsOrigin } from "./analytics-server";

export const ownerCookie = "__Host-port-owner";
export const stateCookie = "__Host-port-owner-state";
export const ownerPath = "/admin/analytics";
export const authPath = "/api/analytics/auth";

export function ownerConfig() {
  const origin = analyticsOrigin();
  const clientId = process.env.PORT_OWNER_GITHUB_CLIENT_ID;
  const clientSecret = process.env.PORT_OWNER_GITHUB_CLIENT_SECRET;
  const ownerId = process.env.PORT_OWNER_GITHUB_ID;
  const secret = process.env.PORT_OWNER_SESSION_SECRET;
  if (
    !origin ||
    !clientId ||
    !clientSecret ||
    !ownerId ||
    !/^\d+$/.test(ownerId) ||
    !secret ||
    secret.length < 48
  )
    return null;
  return {
    origin,
    clientId,
    clientSecret,
    ownerId,
    secret,
    callback: origin + authPath + "/callback",
  };
}

function signed(value: string, secret: string) {
  return createHmac("sha256", secret).update(value).digest("hex");
}
export function equal(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export function ownerSession(id: string) {
  const config = ownerConfig();
  if (!config || id !== config.ownerId) return null;
  const value =
    id +
    "." +
    (Date.now() + 8 * 60 * 60 * 1000) +
    "." +
    randomBytes(16).toString("hex");
  return value + "." + signed(value, config.secret);
}
export function isOwner(token: string | undefined) {
  const config = ownerConfig();
  if (
    !config ||
    !token ||
    !/^\d+\.\d+\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(token)
  )
    return false;
  const [id, expiry, nonce, signature] = token.split(".");
  return (
    id === config.ownerId &&
    Number(expiry) > Date.now() &&
    equal(signature, signed([id, expiry, nonce].join("."), config.secret))
  );
}
export function oauthChallenge() {
  const verifier = randomBytes(32).toString("base64url");
  return {
    verifier,
    state: randomBytes(32).toString("base64url"),
    challenge: createHash("sha256").update(verifier).digest("base64url"),
  };
}
