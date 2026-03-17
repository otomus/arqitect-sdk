import { describe, it, expect } from "vitest";
import { decodeToken, isTokenExpired } from "../src/token.js";
import { buildTestJwt } from "./factories.js";

const MS_PER_SECOND = 1000;
const ONE_HOUR_SECONDS = 3600;
const FIVE_MINUTES_SECONDS = 300;
const TEN_MINUTES_SECONDS = 600;

function nowSeconds(): number {
  return Math.floor(Date.now() / MS_PER_SECOND);
}

describe("decodeToken", () => {
  it("should decode a valid JWT payload", () => {
    const token = buildTestJwt({
      sub: "usr_abc",
      role: "owner",
      name: "Oron",
      iat: 1700000000,
      exp: 1700086400,
    });

    const payload = decodeToken(token);

    expect(payload).toEqual({
      sub: "usr_abc",
      role: "owner",
      name: "Oron",
      iat: 1700000000,
      exp: 1700086400,
    });
  });

  it("should return null for a malformed token", () => {
    expect(decodeToken("not-a-jwt")).toBeNull();
    expect(decodeToken("")).toBeNull();
    expect(decodeToken("a.b")).toBeNull();
  });

  it("should return null for invalid base64 payload", () => {
    expect(decodeToken("header.!!!invalid!!!.signature")).toBeNull();
  });

  it("should handle tokens with extra claims", () => {
    const token = buildTestJwt({
      sub: "usr_1",
      role: "member",
      name: "Test",
      iat: 1700000000,
      exp: 1700086400,
      custom_field: "hello",
    });

    const payload = decodeToken(token);
    expect(payload?.custom_field).toBe("hello");
  });
});

describe("isTokenExpired", () => {
  it("should return false for a token expiring in the future", () => {
    const token = buildTestJwt({ exp: nowSeconds() + ONE_HOUR_SECONDS });

    expect(isTokenExpired(token)).toBe(false);
  });

  it("should return true for an expired token", () => {
    const token = buildTestJwt({ exp: nowSeconds() - ONE_HOUR_SECONDS });

    expect(isTokenExpired(token)).toBe(true);
  });

  it("should respect grace period", () => {
    const token = buildTestJwt({ exp: nowSeconds() + FIVE_MINUTES_SECONDS });

    expect(isTokenExpired(token, 0)).toBe(false);
    expect(isTokenExpired(token, TEN_MINUTES_SECONDS)).toBe(true);
  });

  it("should return true for malformed tokens", () => {
    expect(isTokenExpired("garbage")).toBe(true);
  });

  it("should return true for tokens without exp claim", () => {
    const token = buildTestJwt({ sub: "usr_1" });
    expect(isTokenExpired(token)).toBe(true);
  });
});
