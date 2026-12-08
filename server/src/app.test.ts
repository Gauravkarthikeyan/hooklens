import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { createApp, eventHint, parseResponse, replayUrl } from "./app.js";
import { verifySignature } from "./signatures.js";
import { Store } from "./store.js";

let stores: Store[] = [];
afterEach(() => {
  stores.forEach((s) => s.close());
  stores = [];
});

function setup(opts: Partial<Parameters<typeof createApp>[0]> = {}) {
  const store = new Store(":memory:", 3);
  stores.push(store);
  const app = createApp({ store, ...opts });
  const inbox = store.createInbox("Stripe test");
  return { app, store, inbox };
}

describe("capture", () => {
  it("records method, subpath, query, headers and the exact body bytes", async () => {
    const { app, inbox } = setup();
    const res = await app.request(`/h/${inbox.id}/stripe/events?attempt=2`, {
      method: "POST",
      headers: { "content-type": "application/json", "stripe-signature": "t=1,v1=abc" },
      body: JSON.stringify({ type: "invoice.paid" }),
    });
    expect(res.status).toBe(200);
    const { id } = (await res.json()) as { id: string };

    const detail = (await (await app.request(`/api/requests/${id}`)).json()) as Record<string, unknown>;
    expect(detail).toMatchObject({ method: "POST", path: "/stripe/events", query: "attempt=2", contentType: "application/json" });
    expect(detail.headers).toContainEqual(["stripe-signature", "t=1,v1=abc"]);
    expect(Buffer.from(String(detail.bodyBase64), "base64").toString()).toBe('{"type":"invoice.paid"}');
  });

  it("keeps binary bodies intact", async () => {
    const { app, inbox } = setup();
    const bytes = new Uint8Array([0, 255, 1, 128, 10]);
    const { id } = (await (await app.request(`/h/${inbox.id}`, { method: "PUT", body: bytes })).json()) as { id: string };
    const detail = (await (await app.request(`/api/requests/${id}`)).json()) as { bodyBase64: string; path: string };
    expect([...Buffer.from(detail.bodyBase64, "base64")]).toEqual([...bytes]);
    expect(detail.path).toBe("/");
  });

  it("404s for unknown inboxes and 413s for huge bodies", async () => {
    const { app, inbox } = setup({ maxBodyBytes: 10 });
    expect((await app.request("/h/nope", { method: "POST" })).status).toBe(404);
    expect((await app.request(`/h/${inbox.id}`, { method: "POST", body: "x".repeat(11) })).status).toBe(413);
  });

  it("answers CORS preflights without recording them", async () => {
    const { app, store, inbox } = setup();
    const res = await app.request(`/h/${inbox.id}`, {
      method: "OPTIONS",
      headers: { "access-control-request-method": "POST", origin: "https://example.com" },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(store.listRequests(inbox.id)).toHaveLength(0);
  });

  it("keeps only the newest requests per inbox", async () => {
    const { app, store, inbox } = setup();
    for (let i = 0; i < 5; i++) await app.request(`/h/${inbox.id}/n${i}`, { method: "POST" });
    expect(store.listRequests(inbox.id).map((r) => r.path)).toEqual(["/n4", "/n3", "/n2"]);
  });
});

describe("admin API", () => {
  it("creates, lists, renames and deletes inboxes", async () => {
    const { app } = setup();
    const created = (await (await app.request("/api/inboxes", { method: "POST", body: JSON.stringify({ name: "GitHub" }) })).json()) as { id: string };
    const list = (await (await app.request("/api/inboxes")).json()) as { name: string }[];
    expect(list.map((i) => i.name).sort()).toEqual(["GitHub", "Stripe test"]);
    const renamed = await app.request(`/api/inboxes/${created.id}`, { method: "PATCH", body: JSON.stringify({ name: "GH" }) });
    expect(((await renamed.json()) as { name: string }).name).toBe("GH");
    expect((await app.request(`/api/inboxes/${created.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await app.request(`/api/inboxes/${created.id}`)).status).toBe(404);
  });

  it("lists summaries without bodies, newest first", async () => {
    const { app, inbox } = setup();
    await app.request(`/h/${inbox.id}/a`, { method: "POST", body: "one" });
    await app.request(`/h/${inbox.id}/b`, { method: "POST", body: "two" });
    const list = (await (await app.request(`/api/inboxes/${inbox.id}/requests`)).json()) as Record<string, unknown>[];
    expect(list.map((r) => r.path)).toEqual(["/b", "/a"]);
    expect(list[0]).not.toHaveProperty("bodyBase64");
    expect(list[0]!.bodySize).toBe(3);
  });

  it("requires the token when one is set, but capture stays open", async () => {
    const { app, inbox } = setup({ token: "s3cret" });
    expect((await app.request("/api/inboxes")).status).toBe(401);
    expect((await app.request("/api/inboxes", { headers: { authorization: "Bearer s3cret" } })).status).toBe(200);
    expect((await app.request("/api/inboxes?token=s3cret")).status).toBe(200);
    expect((await app.request(`/h/${inbox.id}`, { method: "POST" })).status).toBe(200);
  });
});

describe("replay", () => {
  it("re-sends method, path, query, headers and body to the target", async () => {
    let seen: Request | undefined;
    const fetchImpl = (async (input: URL | RequestInfo, init?: RequestInit) => {
      seen = new Request(input, init);
      return new Response("handled", { status: 202, headers: { "x-app": "local" } });
    }) as typeof fetch;
    const { app, inbox } = setup({ fetchImpl });
    const { id } = (await (
      await app.request(`/h/${inbox.id}/hooks/github?x=1`, {
        method: "POST",
        headers: { "x-github-event": "push", "content-type": "application/json" },
        body: '{"ref":"main"}',
      })
    ).json()) as { id: string };

    const res = await app.request(`/api/requests/${id}/replay`, {
      method: "POST",
      body: JSON.stringify({ target: "http://localhost:3000/api" }),
    });
    const out = (await res.json()) as { status: number; body: string; url: string };
    expect(out).toMatchObject({ status: 202, body: "handled", url: "http://localhost:3000/api/hooks/github?x=1" });
    expect(seen!.method).toBe("POST");
    expect(seen!.headers.get("x-github-event")).toBe("push");
    expect(seen!.headers.get("host")).toBeNull();
    expect(await seen!.text()).toBe('{"ref":"main"}');
  });

  it("reports unreachable targets as 502 with the error, and rejects bad targets", async () => {
    const fetchImpl = (async () => {
      throw new Error("connect ECONNREFUSED 127.0.0.1:3000");
    }) as typeof fetch;
    const { app, inbox } = setup({ fetchImpl });
    const { id } = (await (await app.request(`/h/${inbox.id}`, { method: "POST" })).json()) as { id: string };
    const res = await app.request(`/api/requests/${id}/replay`, { method: "POST", body: JSON.stringify({ target: "http://localhost:3000" }) });
    expect(res.status).toBe(502);
    expect(((await res.json()) as { error: string }).error).toContain("ECONNREFUSED");
    const bad = await app.request(`/api/requests/${id}/replay`, { method: "POST", body: JSON.stringify({ target: "file:///etc/passwd" }) });
    expect(bad.status).toBe(400);
  });

  it("builds replay URLs from base + path + query", () => {
    expect(replayUrl("http://localhost:3000", { path: "/a/b", query: "" }).toString()).toBe("http://localhost:3000/a/b");
    expect(replayUrl("http://localhost:3000/base/", { path: "/x", query: "q=1" }).toString()).toBe("http://localhost:3000/base/x?q=1");
  });
});

describe("custom responses", () => {
  it("answers with the configured status, body and content type", async () => {
    const { app, inbox } = setup();
    const set = await app.request(`/api/inboxes/${inbox.id}/response`, {
      method: "PUT",
      body: JSON.stringify({ status: 418, contentType: "text/plain", body: "short and stout", delayMs: 0 }),
    });
    expect(set.status).toBe(200);
    const res = await app.request(`/h/${inbox.id}`, { method: "POST" });
    expect(res.status).toBe(418);
    expect(res.headers.get("content-type")).toBe("text/plain");
    expect(res.headers.get("x-hooklens-id")).toBeTruthy();
    expect(await res.text()).toBe("short and stout");
  });

  it("defaults to a JSON acknowledgement and waits when asked to", async () => {
    const { app, inbox } = setup();
    expect(((await (await app.request(`/h/${inbox.id}`, { method: "POST" })).json()) as { ok: boolean }).ok).toBe(true);
    await app.request(`/api/inboxes/${inbox.id}/response`, { method: "PUT", body: JSON.stringify({ status: 200, delayMs: 120 }) });
    const t = performance.now();
    await app.request(`/h/${inbox.id}`, { method: "POST" });
    expect(performance.now() - t).toBeGreaterThanOrEqual(110);
  });

  it("validates settings", () => {
    expect(parseResponse({ status: 99 })).toMatch(/status/);
    expect(parseResponse({ status: 200, delayMs: 60_000 })).toMatch(/delayMs/);
    expect(parseResponse({ status: 201, body: "x" })).toEqual({ status: 201, contentType: "text/plain", body: "x", delayMs: 0 });
  });
});

describe("eventHint", () => {
  const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64");
  const hint = (headers: [string, string][], body?: unknown) =>
    eventHint({ headers, bodyBase64: body === undefined ? "" : b64(body), bodySize: body === undefined ? 0 : 1 });

  it("names the event from the body or a known header", () => {
    expect(hint([], { type: "invoice.paid" })).toBe("invoice.paid");
    expect(hint([], { event: { type: "app_mention" } })).toBe("app_mention");
    expect(hint([["X-GitHub-Event", "push"]], { ref: "main" })).toBe("push");
    expect(hint([["x-github-event", "pull_request"]], { action: "opened" })).toBe("pull_request · opened");
  });

  it("reads form-encoded senders too: Slack commands, Slack interactivity, generic type fields", () => {
    const form = (body: Record<string, string>) =>
      eventHint({
        headers: [["content-type", "application/x-www-form-urlencoded"]],
        bodyBase64: Buffer.from(new URLSearchParams(body).toString()).toString("base64"),
        bodySize: 1,
      });
    expect(form({ command: "/deploy", text: "api production" })).toBe("/deploy");
    expect(form({ payload: JSON.stringify({ type: "block_actions", actions: [] }) })).toBe("block_actions");
    expect(form({ type: "subscription.renewed", id: "9" })).toBe("subscription.renewed");
    expect(form({ name: "no event here" })).toBeNull();
  });

  it("returns null when there is nothing to go on", () => {
    expect(hint([], { amount: 1 })).toBeNull();
    expect(eventHint({ headers: [], bodyBase64: Buffer.from("not json").toString("base64"), bodySize: 8 })).toBeNull();
  });

  it("is included in list summaries and the full request", async () => {
    const { app, inbox } = setup();
    await app.request(`/h/${inbox.id}`, { method: "POST", body: JSON.stringify({ type: "charge.refunded" }) });
    const [first] = (await (await app.request(`/api/inboxes/${inbox.id}/requests`)).json()) as { id: string; hint: string }[];
    expect(first!.hint).toBe("charge.refunded");
    const full = (await (await app.request(`/api/requests/${first!.id}`)).json()) as { hint: string; bodyBase64: string };
    expect(full.hint).toBe("charge.refunded");
    expect(full.bodyBase64).toBeTruthy();
  });
});

describe("signature verification", () => {
  const gh = (secret: string, body: string) => `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

  it("checks captured requests once a secret is set, and never returns the secret", async () => {
    const { app, inbox } = setup();
    const put = (body: unknown) =>
      app.request(`/api/inboxes/${inbox.id}/verify`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

    expect((await put({ provider: "gitlab", secret: "x" })).status).toBe(400);
    const res = await put({ provider: "github", secret: "s3cret-abcd" });
    const text = await res.text();
    expect(text).not.toContain("s3cret");
    expect(JSON.parse(text).verify).toEqual({ provider: "github", secretHint: "…abcd" });

    const body = '{"zen":"Keep it logically awesome."}';
    await app.request(`/h/${inbox.id}`, { method: "POST", headers: { "x-hub-signature-256": gh("s3cret-abcd", body) }, body });
    await app.request(`/h/${inbox.id}`, { method: "POST", headers: { "x-hub-signature-256": gh("wrong", body) }, body });
    const list = (await (await app.request(`/api/inboxes/${inbox.id}/requests`)).json()) as { id: string; signature: { valid: boolean } }[];
    expect(list.map((r) => r.signature.valid)).toEqual([false, true]);
    const full = (await (await app.request(`/api/requests/${list[1]!.id}`)).json()) as { signature: { valid: boolean; reason: string } };
    expect(full.signature).toMatchObject({ valid: true, provider: "github" });

    await put({ provider: null });
    const after = (await (await app.request(`/api/inboxes/${inbox.id}/requests`)).json()) as { signature: unknown }[];
    expect(after[0]!.signature).toBeNull();
  });
});

describe("export", () => {
  it("downloads every request with its body, oldest first", async () => {
    const { app, inbox } = setup();
    await app.request(`/h/${inbox.id}/a`, { method: "POST", body: "one" });
    await app.request(`/h/${inbox.id}/b`, { method: "POST", body: "two" });
    const res = await app.request(`/api/inboxes/${inbox.id}/export`);
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="hooklens-stripe-test.json"');
    const data = (await res.json()) as { format: string; requests: { path: string; bodyBase64: string }[] };
    expect(data.format).toBe("hooklens-export/1");
    expect(data.requests.map((r) => [r.path, Buffer.from(r.bodyBase64, "base64").toString()])).toEqual([["/a", "one"], ["/b", "two"]]);
    expect((await app.request("/api/inboxes/nope/export")).status).toBe(404);
  });
});

describe("search", () => {
  it("finds requests by text inside the body, case-insensitively, with % taken literally", async () => {
    const { app, inbox } = setup();
    await app.request(`/h/${inbox.id}/a`, { method: "POST", body: '{"customer":"cus_Mira"}' });
    await app.request(`/h/${inbox.id}/b`, { method: "POST", body: '{"discount":"100%"}' });
    await app.request(`/h/${inbox.id}/c`, { method: "POST", body: '{"discount":"1000"}' });
    const find = async (q: string) =>
      ((await (await app.request(`/api/inboxes/${inbox.id}/requests?q=${encodeURIComponent(q)}`)).json()) as { path: string }[]).map((r) => r.path);
    expect(await find("CUS_mira")).toEqual(["/a"]);
    expect(await find("100%")).toEqual(["/b"]);
    expect(await find("/c")).toEqual(["/c"]);
    expect(await find("nothing like it")).toEqual([]);
  });
});

describe("replay with resign", () => {
  it("swaps a stale Stripe signature for a fresh one the handler accepts", async () => {
    let seen: Request | undefined;
    const fetchImpl = (async (input: URL | RequestInfo, init?: RequestInit) => {
      seen = new Request(input, init);
      return new Response("ok");
    }) as typeof fetch;
    const { app, store, inbox } = setup({ fetchImpl });
    const body = '{"type":"invoice.paid"}';
    const { id } = (await (
      await app.request(`/h/${inbox.id}`, { method: "POST", headers: { "stripe-signature": "t=1,v1=stale" }, body })
    ).json()) as { id: string };
    const replay = (resign: boolean) =>
      app.request(`/api/requests/${id}/replay`, { method: "POST", body: JSON.stringify({ target: "http://localhost:3000", resign }) });

    expect((await replay(true)).status).toBe(400); // no secret yet
    store.setVerifier(inbox.id, { provider: "stripe", secret: "whsec_x" });
    expect((await replay(true)).status).toBe(200);
    const header = seen!.headers.get("stripe-signature")!;
    expect(header).not.toContain("stale");
    const check = verifySignature("stripe", "whsec_x", { headers: [["stripe-signature", header]], bodyBase64: Buffer.from(body).toString("base64"), receivedAt: Date.now() });
    expect(check.valid).toBe(true);

    await replay(false);
    expect(seen!.headers.get("stripe-signature")).toBe("t=1,v1=stale");
  });
});
