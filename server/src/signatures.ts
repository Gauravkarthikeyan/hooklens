import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Webhook signature checks, one per provider, each following the provider's
 * own docs:
 * - Stripe: `Stripe-Signature: t=<unix>,v1=<hex>[,v1=…]`, HMAC-SHA256 over
 *   `<t>.<raw body>` keyed with the whole `whsec_…` secret. Only `v1` counts
 *   (`v0` is sandbox-only); any matching `v1` is enough (rolled secrets).
 * - GitHub: `X-Hub-Signature-256: sha256=<hex>`, HMAC-SHA256 over the raw body.
 * - Slack: `X-Slack-Signature: v0=<hex>` + `X-Slack-Request-Timestamp`,
 *   HMAC-SHA256 over `v0:<ts>:<raw body>`.
 *
 * Timestamps are judged against when hooklens *received* the request, not
 * against now, so an old capture still says whether it was valid on arrival.
 */
export const PROVIDERS = ["stripe", "github", "slack"] as const;
export type Provider = (typeof PROVIDERS)[number];

export interface SignatureCheck {
  provider: Provider;
  valid: boolean;
  /** One plain sentence: why it passed or failed. */
  reason: string;
}

export interface Signable {
  headers: [string, string][];
  bodyBase64: string;
  receivedAt: number;
}

/** Both Stripe's libraries and Slack's docs use five minutes. */
export const TOLERANCE_S = 300;

const header = (r: Signable, name: string) => r.headers.find(([k]) => k.toLowerCase() === name)?.[1];
const hmacHex = (secret: string, ...parts: (string | Buffer)[]) => {
  const h = createHmac("sha256", secret);
  for (const p of parts) h.update(p);
  return h.digest("hex");
};

/** Constant-time compare of two hex strings. */
function sameHex(a: string, b: string): boolean {
  const x = Buffer.from(a, "utf8");
  const y = Buffer.from(b, "utf8");
  return x.length === y.length && timingSafeEqual(x, y);
}

function stale(tsSeconds: number, receivedAt: number): string | null {
  const skew = Math.abs(receivedAt / 1000 - tsSeconds);
  if (skew <= TOLERANCE_S) return null;
  return `The signature matches, but its timestamp is ${Math.round(skew)} s away from when it arrived (limit ${TOLERANCE_S} s), so a strict handler rejects it as a possible replay.`;
}

export function verifySignature(provider: Provider, secret: string, r: Signable): SignatureCheck {
  const body = Buffer.from(r.bodyBase64, "base64");
  const fail = (reason: string): SignatureCheck => ({ provider, valid: false, reason });
  const pass = (reason: string): SignatureCheck => ({ provider, valid: true, reason });

  switch (provider) {
    case "stripe": {
      const raw = header(r, "stripe-signature");
      if (!raw) return fail("No Stripe-Signature header on this request.");
      const pairs = raw.split(",").map((p) => p.trim().split("=", 2) as [string, string?]);
      const t = pairs.find(([k]) => k === "t")?.[1];
      const v1 = pairs.filter(([k, v]) => k === "v1" && v).map(([, v]) => v!);
      if (!t || !/^\d+$/.test(t)) return fail("Stripe-Signature has no t= timestamp.");
      if (v1.length === 0) return fail("Stripe-Signature has no v1= signature (v0 is sandbox-only and never valid).");
      const expected = hmacHex(secret, `${t}.`, body);
      if (!v1.some((s) => sameHex(s, expected))) return fail("No v1 signature matches this secret. Check it's this endpoint's whsec_ secret and that the body wasn't changed.");
      const old = stale(Number(t), r.receivedAt);
      return old ? fail(old) : pass("v1 signature matches and the timestamp is fresh.");
    }
    case "github": {
      const raw = header(r, "x-hub-signature-256");
      if (!raw) return fail("No X-Hub-Signature-256 header on this request.");
      if (!raw.startsWith("sha256=")) return fail("X-Hub-Signature-256 should start with sha256=.");
      return sameHex(raw.slice(7), hmacHex(secret, body))
        ? pass("sha256 signature matches.")
        : fail("The sha256 signature doesn't match this secret. Check the webhook's secret and that the body wasn't changed.");
    }
    case "slack": {
      const sig = header(r, "x-slack-signature");
      const ts = header(r, "x-slack-request-timestamp");
      if (!sig) return fail("No X-Slack-Signature header on this request.");
      if (!ts || !/^\d+$/.test(ts)) return fail("No X-Slack-Request-Timestamp header on this request.");
      if (!sig.startsWith("v0=")) return fail("X-Slack-Signature should start with v0=.");
      if (!sameHex(sig.slice(3), hmacHex(secret, `v0:${ts}:`, body))) {
        return fail("The v0 signature doesn't match this signing secret (Slack app → Basic Information → Signing Secret).");
      }
      const old = stale(Number(ts), r.receivedAt);
      return old ? fail(old) : pass("v0 signature matches and the timestamp is fresh.");
    }
  }
}

const SIGNATURE_HEADERS: Record<Provider, string[]> = {
  stripe: ["stripe-signature"],
  github: ["x-hub-signature-256"],
  slack: ["x-slack-signature", "x-slack-request-timestamp"],
};

/**
 * `headers` with the provider's signature replaced by a fresh one over `body`,
 * timestamped `nowSeconds`. Used by replay, so a request captured an hour ago
 * still passes a handler's 5-minute replay window.
 */
export function resign(provider: Provider, secret: string, headers: [string, string][], body: Buffer, nowSeconds: number): [string, string][] {
  const drop = new Set(SIGNATURE_HEADERS[provider]);
  const kept = headers.filter(([k]) => !drop.has(k.toLowerCase()));
  const t = String(nowSeconds);
  switch (provider) {
    case "stripe":
      return [...kept, ["stripe-signature", `t=${t},v1=${hmacHex(secret, `${t}.`, body)}`]];
    case "github":
      return [...kept, ["x-hub-signature-256", `sha256=${hmacHex(secret, body)}`]];
    case "slack":
      return [...kept, ["x-slack-request-timestamp", t], ["x-slack-signature", `v0=${hmacHex(secret, `v0:${t}:`, body)}`]];
  }
}
