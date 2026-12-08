import type { CapturedRequest } from "./types";

export function bytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** "just now", "42s ago", "5m ago", "3h ago", then a date. */
export function relativeTime(ts: number, now = Date.now()): string {
  const s = Math.round((now - ts) / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function clockTime(ts: number): string {
  return new Date(ts).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
}

export type DecodedBody =
  | { kind: "empty" }
  | { kind: "json"; text: string; pretty: string; value: unknown }
  | { kind: "form"; text: string; fields: [string, string][] }
  | { kind: "text"; text: string }
  | { kind: "binary"; bytes: Uint8Array };

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Work out what a body is. Content-Type is a hint, not the truth: plenty of
 * senders post JSON as text/plain, so JSON is detected by parsing.
 */
export function decodeBody(b64: string, contentType: string | null): DecodedBody {
  const raw = base64ToBytes(b64);
  if (raw.length === 0) return { kind: "empty" };
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(raw);
  } catch {
    return { kind: "binary", bytes: raw };
  }
  // Control characters other than whitespace mean it isn't really text.
  if (/[\u0000-\u0008\u000e-\u001f]/.test(text)) return { kind: "binary", bytes: raw };

  const trimmed = text.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const value: unknown = JSON.parse(trimmed);
      return { kind: "json", text, pretty: JSON.stringify(value, null, 2), value };
    } catch {
      /* not JSON after all */
    }
  }
  if (contentType?.includes("application/x-www-form-urlencoded")) {
    return { kind: "form", text, fields: [...new URLSearchParams(text).entries()] };
  }
  return { kind: "text", text };
}

/** Classic hex dump: offset, 16 bytes, ASCII column. */
export function hexDump(data: Uint8Array, maxBytes = 4096): string {
  const lines: string[] = [];
  const n = Math.min(data.length, maxBytes);
  for (let off = 0; off < n; off += 16) {
    const chunk = data.subarray(off, Math.min(off + 16, n));
    const hex = [...chunk].map((b) => b.toString(16).padStart(2, "0")).join(" ");
    const ascii = [...chunk].map((b) => (b >= 0x20 && b < 0x7f ? String.fromCharCode(b) : ".")).join("");
    lines.push(`${off.toString(16).padStart(8, "0")}  ${hex.padEnd(47)}  ${ascii}`);
  }
  if (data.length > n) lines.push(`… ${data.length - n} more bytes`);
  return lines.join("\n");
}

/** Single-quote for a POSIX shell. */
function shellQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

/** Bash ANSI-C quoting, so arbitrary bytes survive a copy-paste. */
function ansiC(bytes: Uint8Array): string {
  let out = "$'";
  for (const b of bytes) {
    if (b === 0x27) out += "\\'";
    else if (b === 0x5c) out += "\\\\";
    else if (b >= 0x20 && b < 0x7f) out += String.fromCharCode(b);
    else out += `\\x${b.toString(16).padStart(2, "0")}`;
  }
  return out + "'";
}

const SKIP_HEADERS = new Set(["host", "content-length", "connection", "accept-encoding", "transfer-encoding"]);

/** A curl command that sends the same request to `url`, one flag per line. */
export function toCurl(r: CapturedRequest, url: string): string {
  const lines = [`curl -X ${r.method} ${shellQuote(url)}`];
  for (const [k, v] of r.headers) {
    if (!SKIP_HEADERS.has(k.toLowerCase())) lines.push(`-H ${shellQuote(`${k}: ${v}`)}`);
  }
  if (r.bodyBase64) {
    const body = base64ToBytes(r.bodyBase64);
    const binary = decodeBody(r.bodyBase64, r.contentType).kind === "binary";
    lines.push(`--data-binary ${binary ? ansiC(body) : shellQuote(new TextDecoder().decode(body))}`);
  }
  return lines.join(" \\\n  ");
}

export function fullUrl(base: string, r: { path: string; query: string }): string {
  return `${base}${r.path === "/" ? "" : r.path}${r.query ? `?${r.query}` : ""}`;
}

/** "Today", "Yesterday", then "Mon 7 Dec" (local time), for grouping the request list. */
export function dayLabel(ts: number, now = Date.now()): string {
  const day = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const diff = Math.round((day(now) - day(ts)) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return new Date(ts).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

export function textToBase64(text: string): string {
  let bin = "";
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b);
  return btoa(bin);
}
