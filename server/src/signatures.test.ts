import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { resign, verifySignature, type Signable } from "./signatures.js";

const req = (headers: [string, string][], body: string, receivedAt = Date.now()): Signable => ({
  headers,
  bodyBase64: Buffer.from(body).toString("base64"),
  receivedAt,
});
const hex = (secret: string, msg: string) => createHmac("sha256", secret).update(msg).digest("hex");

describe("GitHub", () => {
  // The worked example from GitHub's "Validating webhook deliveries" docs.
  const secret = "It's a Secret to Everybody";
  const sig = "sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17";

  it("accepts the documented example", () => {
    expect(verifySignature("github", secret, req([["X-Hub-Signature-256", sig]], "Hello, World!")).valid).toBe(true);
  });
  it("rejects a changed body or the wrong secret", () => {
    expect(verifySignature("github", secret, req([["x-hub-signature-256", sig]], "Hello, World?")).valid).toBe(false);
    expect(verifySignature("github", "nope", req([["x-hub-signature-256", sig]], "Hello, World!")).valid).toBe(false);
  });
  it("explains a missing header", () => {
    expect(verifySignature("github", secret, req([], "x")).reason).toMatch(/No X-Hub-Signature-256/);
  });
});

describe("Slack", () => {
  // The worked example from Slack's "Verifying requests from Slack" docs.
  const secret = "8f742231b10e8888abcd99yyyzzz85a5";
  const ts = "1531420618";
  const body =
    "token=xyzz0WbapA4vBCDEFasx0q6G&team_id=T1DC2JH3J&team_domain=testteamnow&channel_id=G8PSS9T3V&channel_name=foobar&user_id=U2CERLKJA&user_name=roadrunner&command=%2Fwebhook-collect&text=&response_url=https%3A%2F%2Fhooks.slack.com%2Fcommands%2FT1DC2JH3J%2F397700885554%2F96rGlfmibIGlgcZRskXaIFfN&trigger_id=398738663015.47445629121.803a0bc887a14d10d2c447fce8b6703c";
  const headers: [string, string][] = [
    ["x-slack-request-timestamp", ts],
    ["x-slack-signature", "v0=a2114d57b48eac39b9ad189dd8316235a7b4a8d21a10bd27519666489c69b503"],
  ];
  const arrived = Number(ts) * 1000 + 2_000;

  it("accepts the documented example when it arrived on time", () => {
    expect(verifySignature("slack", secret, req(headers, body, arrived))).toMatchObject({ valid: true });
  });
  it("flags a correct signature that arrived too late as a replay", () => {
    const r = verifySignature("slack", secret, req(headers, body, arrived + 10 * 60_000));
    expect(r.valid).toBe(false);
    expect(r.reason).toMatch(/timestamp/);
  });
  it("rejects the wrong secret", () => {
    expect(verifySignature("slack", "other", req(headers, body, arrived)).valid).toBe(false);
  });
});

describe("Stripe", () => {
  const secret = "whsec_test_secret";
  const body = '{"id":"evt_1","type":"invoice.paid"}';
  const t = 1_796_000_000;
  const good = hex(secret, `${t}.${body}`);
  const at = t * 1000 + 1_000;

  it("accepts a valid v1 signature, ignoring v0 and debug entries", () => {
    const h = `t=${t},v0=${"0".repeat(64)},v1=${good},destination=we_123`;
    expect(verifySignature("stripe", secret, req([["Stripe-Signature", h]], body, at)).valid).toBe(true);
  });
  it("accepts when any of several v1 signatures matches (rolled secret)", () => {
    const h = `t=${t},v1=${hex("whsec_old", `${t}.${body}`)},v1=${good}`;
    expect(verifySignature("stripe", secret, req([["stripe-signature", h]], body, at)).valid).toBe(true);
  });
  it("never accepts a v0-only header, even if it would match", () => {
    const r = verifySignature("stripe", secret, req([["stripe-signature", `t=${t},v0=${good}`]], body, at));
    expect(r.valid).toBe(false);
    expect(r.reason).toMatch(/v1/);
  });
  it("rejects a tampered body and a stale timestamp", () => {
    const h = `t=${t},v1=${good}`;
    expect(verifySignature("stripe", secret, req([["stripe-signature", h]], body + " ", at)).valid).toBe(false);
    expect(verifySignature("stripe", secret, req([["stripe-signature", h]], body, at + 301_000)).valid).toBe(false);
  });
});

describe("resign", () => {
  it.each(["stripe", "github", "slack"] as const)("produces %s headers that verify at the new time, replacing the old ones", (provider) => {
    const body = '{"hello":"again"}';
    const old: [string, string][] = [
      ["content-type", "application/json"],
      ["Stripe-Signature", "t=1,v1=00"],
      ["X-Hub-Signature-256", "sha256=00"],
      ["X-Slack-Signature", "v0=00"],
      ["X-Slack-Request-Timestamp", "1"],
    ];
    const now = 1_900_000_000;
    const headers = resign(provider, "s3cret", old, Buffer.from(body), now);
    expect(verifySignature(provider, "s3cret", req(headers, body, now * 1000)).valid).toBe(true);
    expect(headers.filter(([k]) => k.toLowerCase().includes("signature") && k.toLowerCase().includes(provider === "github" ? "hub" : provider))).toHaveLength(1);
    expect(headers).toContainEqual(["content-type", "application/json"]);
  });
});
