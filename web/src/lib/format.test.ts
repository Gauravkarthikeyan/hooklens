import { describe, expect, it } from "vitest";
import { bytes, dayLabel, decodeBody, fullUrl, hexDump, relativeTime, toCurl } from "./format";
import type { CapturedRequest } from "./types";

const b64 = (s: string | Uint8Array) => Buffer.from(s).toString("base64");

function req(over: Partial<CapturedRequest> = {}): CapturedRequest {
  return {
    id: "r1",
    inboxId: "i1",
    receivedAt: 0,
    method: "POST",
    path: "/hooks",
    query: "",
    headers: [
      ["host", "hooklens.dev"],
      ["content-type", "application/json"],
      ["x-sig", "it's signed"],
    ],
    bodyBase64: b64('{"a":1}'),
    bodySize: 7,
    contentType: "application/json",
    ip: null,
    ...over,
  };
}

describe("decodeBody", () => {
  it("detects JSON even when sent as text/plain", () => {
    const d = decodeBody(b64('{"event":"push"}'), "text/plain");
    expect(d.kind).toBe("json");
    expect(d.kind === "json" && d.pretty).toBe('{\n  "event": "push"\n}');
  });

  it("parses urlencoded forms", () => {
    const d = decodeBody(b64("a=1&b=two+words"), "application/x-www-form-urlencoded");
    expect(d).toMatchObject({ kind: "form", fields: [["a", "1"], ["b", "two words"]] });
  });

  it("falls back to text, binary and empty", () => {
    expect(decodeBody(b64("{not json"), null).kind).toBe("text");
    expect(decodeBody(b64(new Uint8Array([0xff, 0xfe, 0x00])), null).kind).toBe("binary");
    expect(decodeBody(b64(new Uint8Array([0x01, 0x41])), null).kind).toBe("binary");
    expect(decodeBody("", null).kind).toBe("empty");
  });
});

describe("toCurl", () => {
  it("rebuilds the request, quoting safely and skipping hop headers", () => {
    const curl = toCurl(req(), "http://localhost:3000/hooks");
    expect(curl).toBe(
      [
        "curl -X POST 'http://localhost:3000/hooks'",
        "-H 'content-type: application/json'",
        "-H 'x-sig: it'\\''s signed'",
        "--data-binary '{\"a\":1}'",
      ].join(" \\\n  "),
    );
  });

  it("uses ANSI-C quoting for binary bodies", () => {
    const curl = toCurl(req({ bodyBase64: b64(new Uint8Array([0, 0x27, 0x41])), contentType: null }), "http://x");
    expect(curl).toContain("--data-binary $'\\x00\\'A'");
  });

  it("omits the body flag when there is no body", () => {
    expect(toCurl(req({ method: "GET", bodyBase64: "", bodySize: 0 }), "http://x")).not.toContain("--data");
  });
});

describe("small formatters", () => {
  it("bytes", () => {
    expect([bytes(12), bytes(2048), bytes(50 * 1024), bytes(3 * 1024 * 1024)]).toEqual(["12 B", "2.0 KB", "50 KB", "3.0 MB"]);
  });

  it("relativeTime", () => {
    const now = 1_000_000_000;
    expect(relativeTime(now - 2_000, now)).toBe("just now");
    expect(relativeTime(now - 42_000, now)).toBe("42s ago");
    expect(relativeTime(now - 5 * 60_000, now)).toBe("5m ago");
    expect(relativeTime(now - 3 * 3_600_000, now)).toBe("3h ago");
  });

  it("fullUrl and hexDump", () => {
    expect(fullUrl("http://h/h/abc", { path: "/", query: "" })).toBe("http://h/h/abc");
    expect(fullUrl("http://h/h/abc", { path: "/x", query: "a=1" })).toBe("http://h/h/abc/x?a=1");
    expect(hexDump(new Uint8Array([0x48, 0x69, 0x00]))).toBe("00000000  48 69 00" + " ".repeat(39) + "  Hi.");
  });
});

describe("dayLabel", () => {
  const now = new Date(2026, 11, 8, 14, 0).getTime();
  it("names today and yesterday by calendar day, not 24h windows", () => {
    expect(dayLabel(new Date(2026, 11, 8, 0, 5).getTime(), now)).toBe("Today");
    expect(dayLabel(new Date(2026, 11, 7, 23, 59).getTime(), now)).toBe("Yesterday");
  });
  it("falls back to a date further back", () => {
    expect(dayLabel(new Date(2026, 11, 1, 12).getTime(), now)).not.toMatch(/Today|Yesterday/);
  });
});
