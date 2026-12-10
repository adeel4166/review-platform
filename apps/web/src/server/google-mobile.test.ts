import { generateKeyPairSync, createSign } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { googleMobileAudiences, resetGoogleKeyCache, verifyGoogleIdToken } from "./google-mobile";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" };
const NOW = 1_800_000_000_000;
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

function token(claims: Record<string, unknown>, head: Record<string, unknown> = { alg: "RS256", kid: "k1", typ: "JWT" }) {
  const unsigned = `${b64(head)}.${b64({ iss: "https://accounts.google.com", aud: "web-client", exp: NOW / 1000 + 600, iat: NOW / 1000, email: "Ann@Example.com", email_verified: true, name: "Ann", ...claims })}`;
  return `${unsigned}.${createSign("RSA-SHA256").update(unsigned).sign(privateKey).toString("base64url")}`;
}

const fetchFn = vi.fn<(url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>>(async () => ({ ok: true, json: async () => ({ keys: [jwk] }) }));
const deps = { audiences: ["web-client"], fetchFn, nowMs: () => NOW };

describe("verifyGoogleIdToken", () => {
  beforeEach(() => { resetGoogleKeyCache(); fetchFn.mockClear(); });

  it("accepts a valid token and caches the keys", async () => {
    expect(await verifyGoogleIdToken(token({}), deps)).toEqual({ email: "Ann@Example.com", email_verified: true, name: "Ann" });
    await verifyGoogleIdToken(token({}), deps);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("rejects a wrong audience, issuer, expiry or signature", async () => {
    expect(await verifyGoogleIdToken(token({ aud: "other" }), deps)).toBeNull();
    expect(await verifyGoogleIdToken(token({ iss: "evil.com" }), deps)).toBeNull();
    expect(await verifyGoogleIdToken(token({ exp: NOW / 1000 - 3600 }), deps)).toBeNull();
    const t = token({});
    expect(await verifyGoogleIdToken(`${t.slice(0, t.lastIndexOf("."))}.${token({ email: "x@y.z" }).split(".")[2]}`, deps)).toBeNull();
    expect(await verifyGoogleIdToken(token({}, { alg: "none", kid: "k1" }), deps)).toBeNull();
    expect(await verifyGoogleIdToken("garbage", deps)).toBeNull();
  });

  it("refetches keys once for an unknown kid", async () => {
    expect(await verifyGoogleIdToken(token({}, { alg: "RS256", kid: "k9" }), deps)).toBeNull();
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("is off without a configured audience", async () => {
    expect(await verifyGoogleIdToken(token({}), { ...deps, audiences: [] })).toBeNull();
    expect(googleMobileAudiences({ AUTH_GOOGLE_ID: "web-client", AUTH_GOOGLE_MOBILE_AUDIENCES: " a , ,b" })).toEqual(["web-client", "a", "b"]);
  });
});
