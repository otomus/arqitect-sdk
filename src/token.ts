/**
 * Lightweight JWT decoding — extracts the payload without cryptographic verification.
 *
 * Verification is the server's responsibility; the client only needs to
 * read claims like `exp`, `sub`, `role` for UI and session logic.
 */

import type { TokenPayload } from "./types.js";

const JWT_SEGMENT_COUNT = 3;
const MS_PER_SECOND = 1000;

/**
 * Decode a base64url-encoded string to a UTF-8 string.
 *
 * @param base64url - Base64url-encoded input (no padding required)
 * @returns Decoded UTF-8 string
 */
function decodeBase64Url(base64url: string): string {
  const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);

  const binary = atob(padded);

  // atob returns a Latin-1 string where each char is one byte.
  // To properly decode multi-byte UTF-8 (e.g. non-ASCII names in claims),
  // we percent-encode each byte and let decodeURIComponent reassemble the codepoints.
  return decodeURIComponent(
    binary
      .split("")
      .map((c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0"))
      .join(""),
  );
}

/**
 * Decode a JWT token and return its payload claims.
 * Does NOT verify the signature — use this only for reading claims client-side.
 *
 * @param token - Raw JWT string (header.payload.signature)
 * @returns Decoded payload, or null if the token is malformed
 */
export function decodeToken(token: string): TokenPayload | null {
  try {
    const segments = token.split(".");
    if (segments.length !== JWT_SEGMENT_COUNT) return null;

    const json = decodeBase64Url(segments[1]!);
    return JSON.parse(json) as TokenPayload;
  } catch {
    return null;
  }
}

/**
 * Check whether a token has expired (or will expire within a grace window).
 *
 * @param token - Raw JWT string
 * @param graceSeconds - Seconds before actual expiry to consider it expired (default 0)
 * @returns true if expired or unreadable, false if still valid
 */
export function isTokenExpired(token: string, graceSeconds = 0): boolean {
  const payload = decodeToken(token);
  if (!payload?.exp) return true;

  const nowSeconds = Math.floor(Date.now() / MS_PER_SECOND);
  return nowSeconds >= payload.exp - graceSeconds;
}
