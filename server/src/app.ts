import { EventEmitter } from "node:events";
import { Hono, type Context } from "hono";
import { streamSSE } from "hono/streaming";
import { PROVIDERS, resign, verifySignature, type Provider } from "./signatures.js";
import type { CapturedRequest, ResponseSettings, Store, Verifier } from "./store.js";

export interface AppOptions {
  store: Store;
  /** If set, /api/* requires `Authorization: Bearer <token>` (or ?token= for EventSource). */
  token?: string;
  /** Largest body accepted at a capture URL, in bytes. */
  maxBodyBytes?: number;
  /** For tests: what fetch() replay uses. */
  fetchImpl?: typeof fetch;
}

/** Headers that describe one hop, not the request; never forwarded on replay. */
const HOP_BY_HOP = new Set([
  "host",
  "connection",
  "content-length",
  "keep-alive",
  "proxy-connection",
  "transfer-encoding",
  "upgrade",
  "te",
  "trailer",
]);

/** Headers that name the event on common webhook senders. */
const EVENT_HEADERS = ["x-github-event", "x-gitlab-event", "x-event-key", "x-shopify-topic", "x-event-type", "x-webhook-event"];

/**
 * A short label for the request list, so ten identical POST /webhooks rows can
 * be told apart: the event name from a well-known header, or from a `type`,
 * `event` or `action` field in a JSON body (Stripe, Slack events, GitHub actions).
 */
export function eventHint(r: Pick<CapturedRequest, "headers" | "bodyBase64" | "bodySize">): string | null {
  const headers = new Map(r.headers.map(([k, v]) => [k.toLowerCase(), v]));
  const fromHeader = EVENT_HEADERS.map((h) => headers.get(h)).find(Boolean);
  let fromBody: string | undefined;
  const label = (...candidates: unknown[]) =>
    candidates.find((v): v is string => typeof v === "string" && v.length > 0 && v.length <= 80);
  if (r.bodySize > 0 && r.bodySize <= 256 * 1024) {
    const text = Buffer.from(r.bodyBase64, "base64").toString("utf8");
    if (headers.get("content-type")?.includes("application/x-www-form-urlencoded")) {
      // Slack slash commands send `command`; Slack interactivity wraps JSON in
      // a `payload` field; other form senders tend to use `type` or `event`.
      const form = new URLSearchParams(text);
      let payloadType: unknown;
      try {
        payloadType = (JSON.parse(form.get("payload") ?? "null") as { type?: unknown } | null)?.type;
      } catch {
        /* not JSON */
      }
      fromBody = label(form.get("command"), payloadType, form.get("type"), form.get("event"));
    } else {
      try {
        const body = JSON.parse(text) as Record<string, unknown>;
        fromBody = label(body.type, body.event, (body.event as { type?: unknown } | undefined)?.type, body.action);
      } catch {
        /* not JSON */
      }
    }
  }
  if (fromHeader && fromBody && fromBody !== fromHeader) return `${fromHeader} · ${fromBody}`;
  return fromHeader ?? fromBody ?? null;
}

/** What the list view and the live stream carry: everything but the body, plus a hint. */
export function summary(r: CapturedRequest, verifier: Verifier | null = null) {
  const { bodyBase64: _body, ...rest } = r;
  return { ...rest, hint: eventHint(r), signature: verifier ? verifySignature(verifier.provider, verifier.secret, r) : null };
}

export function createApp(opts: AppOptions) {
  const { store, token } = opts;
  const maxBody = opts.maxBodyBytes ?? 1024 * 1024;
  const doFetch = opts.fetchImpl ?? fetch;
  const live = new EventEmitter();
  live.setMaxListeners(0);
  const app = new Hono();

  // ---- capture: anything sent to /h/<inbox>[/any/path] is recorded --------
  const capture = async (c: Context) => {
    const inboxId = c.req.param("inbox")!;
    const inbox = store.getInbox(inboxId);
    if (!inbox) return c.json({ error: "no such inbox" }, 404);

    // Answer CORS preflights for browser senders, but don't record them.
    if (c.req.method === "OPTIONS" && c.req.header("access-control-request-method")) {
      return new Response(null, { status: 204, headers: corsHeaders(c) });
    }

    const body = new Uint8Array(await c.req.arrayBuffer());
    if (body.byteLength > maxBody) {
      return c.json({ error: `body larger than ${maxBody} bytes` }, 413);
    }
    const url = new URL(c.req.url);
    const prefix = `/h/${inboxId}`;
    const saved = store.addRequest({
      inboxId,
      method: c.req.method,
      path: url.pathname.slice(prefix.length) || "/",
      query: url.search.replace(/^\?/, ""),
      headers: [...c.req.raw.headers.entries()],
      bodyBase64: Buffer.from(body).toString("base64"),
      bodySize: body.byteLength,
      contentType: c.req.header("content-type") ?? null,
      ip: clientIp(c),
    });
    live.emit(inboxId, saved);

    const { status, contentType, body: replyBody, delayMs } = inbox.response;
    if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
    // An empty configured body means the default acknowledgement.
    const reply = replyBody === "" ? JSON.stringify({ ok: true, id: saved.id }) : replyBody;
    return new Response(status === 204 || status === 304 ? null : reply, {
      status,
      headers: { ...corsHeaders(c), "content-type": replyBody === "" ? "application/json" : contentType, "x-hooklens-id": saved.id },
    });
  };
  app.all("/h/:inbox", capture);
  app.all("/h/:inbox/*", capture);

  // ---- admin API --------------------------------------------------------------
  const api = new Hono();
  api.use("*", async (c, next) => {
    if (!token) return next();
    const given = c.req.header("authorization")?.replace(/^Bearer\s+/i, "") ?? c.req.query("token");
    if (given !== token) return c.json({ error: "unauthorized" }, 401);
    return next();
  });

  api.get("/inboxes", (c) => c.json(store.listInboxes()));
  api.post("/inboxes", async (c) => {
    const { name } = await c.req.json<{ name?: string }>().catch(() => ({ name: undefined }));
    return c.json(store.createInbox(name), 201);
  });
  api.get("/inboxes/:id", (c) => {
    const inbox = store.getInbox(c.req.param("id"));
    return inbox ? c.json(inbox) : c.json({ error: "not found" }, 404);
  });
  api.patch("/inboxes/:id", async (c) => {
    const { name } = await c.req.json<{ name?: string }>();
    if (!name?.trim()) return c.json({ error: "name required" }, 400);
    return store.renameInbox(c.req.param("id"), name) ? c.json(store.getInbox(c.req.param("id"))) : c.json({ error: "not found" }, 404);
  });
  api.put("/inboxes/:id/response", async (c) => {
    const parsed = parseResponse(await c.req.json().catch(() => null));
    if (typeof parsed === "string") return c.json({ error: parsed }, 400);
    return store.setResponse(c.req.param("id"), parsed) ? c.json(store.getInbox(c.req.param("id"))) : c.json({ error: "not found" }, 404);
  });
  // Signature checking: {provider, secret} to set, {provider: null} to turn off.
  api.put("/inboxes/:id/verify", async (c) => {
    const parsed = parseVerifier(await c.req.json().catch(() => null));
    if (typeof parsed === "string") return c.json({ error: parsed }, 400);
    return store.setVerifier(c.req.param("id"), parsed) ? c.json(store.getInbox(c.req.param("id"))) : c.json({ error: "not found" }, 404);
  });
  api.delete("/inboxes/:id", (c) =>
    store.deleteInbox(c.req.param("id")) ? c.body(null, 204) : c.json({ error: "not found" }, 404),
  );

  api.get("/inboxes/:id/requests", (c) => {
    const limit = Math.min(200, Math.max(1, Number(c.req.query("limit") ?? 50)));
    const before = c.req.query("before");
    const verifier = store.getVerifier(c.req.param("id"));
    const q = c.req.query("q");
    return c.json(store.listRequests(c.req.param("id"), limit, before ? Number(before) : undefined, q).map((r) => summary(r, verifier)));
  });
  // Everything in an inbox as one JSON file (bodies base64), oldest first, for
  // attaching to a bug report or diffing two runs.
  api.get("/inboxes/:id/export", (c) => {
    const inbox = store.getInbox(c.req.param("id"));
    if (!inbox) return c.json({ error: "not found" }, 404);
    const verifier = store.getVerifier(inbox.id);
    const requests = store.listRequests(inbox.id, store.maxPerInbox).reverse().map((r) => ({ ...r, ...summary(r, verifier), bodyBase64: r.bodyBase64 }));
    const slug = inbox.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || inbox.id;
    c.header("content-disposition", `attachment; filename="hooklens-${slug}.json"`);
    return c.json({ format: "hooklens-export/1", exportedAt: Date.now(), inbox: { id: inbox.id, name: inbox.name }, requests });
  });
  api.delete("/inboxes/:id/requests", (c) => c.json({ deleted: store.clearInbox(c.req.param("id")) }));

  api.get("/requests/:id", (c) => {
    const r = store.getRequest(c.req.param("id"));
    return r ? c.json({ ...r, ...summary(r, store.getVerifier(r.inboxId)) }) : c.json({ error: "not found" }, 404);
  });
  api.delete("/requests/:id", (c) =>
    store.deleteRequest(c.req.param("id")) ? c.body(null, 204) : c.json({ error: "not found" }, 404),
  );

  // Live updates: one SSE event per captured request.
  api.get("/inboxes/:id/stream", (c) => {
    const inboxId = c.req.param("id");
    if (!store.getInbox(inboxId)) return c.json({ error: "not found" }, 404);
    return streamSSE(c, async (stream) => {
      const onRequest = (r: CapturedRequest) => {
        void stream.writeSSE({ event: "request", data: JSON.stringify(summary(r, store.getVerifier(inboxId))), id: r.id });
      };
      live.on(inboxId, onRequest);
      stream.onAbort(() => {
        live.off(inboxId, onRequest);
      });
      await stream.writeSSE({ event: "ready", data: "{}" });
      while (!stream.aborted) {
        await stream.sleep(15_000);
        if (!stream.aborted) await stream.writeSSE({ event: "ping", data: "{}" });
      }
    });
  });

  // Replay a captured request against another base URL (usually localhost).
  api.post("/requests/:id/replay", async (c) => {
    const r = store.getRequest(c.req.param("id"));
    if (!r) return c.json({ error: "not found" }, 404);
    const { target, resign: fresh } = await c.req.json<{ target?: string; resign?: boolean }>().catch(() => ({ target: undefined, resign: false }));
    const verifier = fresh ? store.getVerifier(r.inboxId) : null;
    if (fresh && !verifier) return c.json({ error: "resign needs a signing secret on this inbox" }, 400);
    let url: URL;
    try {
      url = replayUrl(target ?? "", r);
    } catch {
      return c.json({ error: "target must be an http(s) URL, e.g. http://localhost:3000" }, 400);
    }
    // Optionally swap in a fresh signature, so timestamped schemes pass again.
    const sent = verifier
      ? resign(verifier.provider, verifier.secret, r.headers, Buffer.from(r.bodyBase64, "base64"), Math.floor(Date.now() / 1000))
      : r.headers;
    const headers = new Headers(sent.filter(([k]) => !HOP_BY_HOP.has(k.toLowerCase())));
    const hasBody = !["GET", "HEAD"].includes(r.method) && r.bodySize > 0;
    const started = performance.now();
    try {
      const res = await doFetch(url, {
        method: r.method,
        headers,
        body: hasBody ? Buffer.from(r.bodyBase64, "base64") : undefined,
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
      });
      const text = await res.text();
      const limit = 100_000;
      return c.json({
        url: url.toString(),
        status: res.status,
        statusText: res.statusText,
        headers: [...res.headers.entries()],
        body: text.length > limit ? text.slice(0, limit) : text,
        truncated: text.length > limit,
        durationMs: Math.round(performance.now() - started),
      });
    } catch (err) {
      return c.json(
        { url: url.toString(), error: err instanceof Error ? err.message : String(err), durationMs: Math.round(performance.now() - started) },
        502,
      );
    }
  });

  app.route("/api", api);
  return app;
}

/** Validates a response-settings payload; returns an error message on failure. */
export function parseResponse(input: unknown): ResponseSettings | string {
  if (typeof input !== "object" || input === null) return "expected a JSON object";
  const r = input as Record<string, unknown>;
  const status = Number(r.status);
  if (!Number.isInteger(status) || status < 200 || status > 599) return "status must be 200–599";
  const delayMs = Number(r.delayMs ?? 0);
  if (!Number.isInteger(delayMs) || delayMs < 0 || delayMs > 30_000) return "delayMs must be 0–30000";
  const body = typeof r.body === "string" ? r.body : "";
  if (body.length > 64_000) return "body must be under 64 KB";
  const contentType = typeof r.contentType === "string" && r.contentType.trim() ? r.contentType.trim() : "text/plain";
  return { status, contentType, body, delayMs };
}

/** Validates a verify payload; null turns checking off, a string is an error. */
export function parseVerifier(input: unknown): Verifier | null | string {
  if (typeof input !== "object" || input === null) return "expected a JSON object";
  const { provider, secret } = input as Record<string, unknown>;
  if (provider === null) return null;
  if (!PROVIDERS.includes(provider as Provider)) return `provider must be one of ${PROVIDERS.join(", ")} (or null)`;
  if (typeof secret !== "string" || !secret.trim()) return "secret required";
  if (secret.length > 512) return "secret is too long";
  return { provider: provider as Provider, secret: secret.trim() };
}

/** target base + the captured subpath + the captured query. */
export function replayUrl(target: string, r: Pick<CapturedRequest, "path" | "query">): URL {
  const base = new URL(target);
  if (base.protocol !== "http:" && base.protocol !== "https:") throw new Error("bad protocol");
  const url = new URL(base.pathname.replace(/\/$/, "") + r.path, base);
  url.search = r.query;
  return url;
}

function corsHeaders(c: Context): Record<string, string> {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "access-control-allow-headers": c.req.header("access-control-request-headers") ?? "*",
  };
}

function clientIp(c: Context): string | null {
  const forwarded = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  const incoming = (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming;
  return incoming?.socket?.remoteAddress ?? null;
}
