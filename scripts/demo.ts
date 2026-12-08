// Fills a running hooklens with realistic-looking (but fake) webhooks, for
// screenshots and for trying the UI: `npm run demo -- http://localhost:8787`.
// Every id below is made up; nothing here talks to Stripe, GitHub or Slack.

import { createHmac } from "node:crypto";

const base = (process.argv[2] ?? "http://localhost:8787").replace(/\/$/, "");
const token = process.env.HOOKLENS_TOKEN;
const auth: Record<string, string> = token ? { authorization: `Bearer ${token}` } : {};

async function inbox(name: string): Promise<string> {
  const res = await fetch(`${base}/api/inboxes`, {
    method: "POST",
    headers: { "content-type": "application/json", ...auth },
    body: JSON.stringify({ name }),
  });
  return ((await res.json()) as { id: string }).id;
}

async function send(id: string, path: string, headers: Record<string, string>, body?: string | URLSearchParams, method = "POST") {
  await fetch(`${base}/h/${id}${path}`, { method, headers: { "x-forwarded-for": "203.0.113.24", ...headers }, body });
  await new Promise((r) => setTimeout(r, 120));
}

// Stripe events are really signed (with a made-up secret), and the inbox is set
// up to check them, so signature verification has something to show. The last
// one is signed with a different secret on purpose.
const DEMO_STRIPE_SECRET = "whsec_hooklens_demo_only_7d1e";
const stripeHeaders = (t: number, body: string, secret = DEMO_STRIPE_SECRET) => ({
  "content-type": "application/json; charset=utf-8",
  "user-agent": "Stripe/1.0 (+https://stripe.com/docs/webhooks)",
  "stripe-signature": `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`,
});

const now = Math.floor(Date.now() / 1000);

const slack = await inbox("Slack app · /deploy");
await send(
  slack,
  "/slack/commands",
  {
    "content-type": "application/x-www-form-urlencoded",
    "user-agent": "Slackbot 1.0 (+https://api.slack.com/robots)",
    "x-slack-request-timestamp": String(now),
    "x-slack-signature": "v0=a2114d57b48eac39b9ad189dd8316235a7b4a8d21a10bd27519666489c69b503",
  },
  new URLSearchParams({
    token: "demo-verification-token",
    team_domain: "acme-demo",
    channel_name: "deploys",
    user_name: "mira",
    command: "/deploy",
    text: "api production",
    response_url: "https://hooks.slack.example/commands/T000/B000/demo",
  }),
);

const github = await inbox("GitHub · acme/api");
const ghHeaders = (event: string, n: number) => ({
  "content-type": "application/json",
  "user-agent": "GitHub-Hookshot/4f1c2d9",
  "x-github-event": event,
  "x-github-delivery": `7b3e1f20-0c4d-11ef-8f3a-0000000000${n.toString().padStart(2, "0")}`,
  "x-github-hook-id": "482910577",
  "x-hub-signature-256": "sha256=9a7d0e5c4f2b8e1d3c6a5b4f7e8d9c0b1a2f3e4d5c6b7a8f9e0d1c2b3a4f5e6d",
});
await send(github, "/github", ghHeaders("ping", 1), JSON.stringify({ zen: "Design for failure.", hook_id: 482910577 }));
await send(
  github,
  "/github",
  ghHeaders("pull_request", 2),
  JSON.stringify({
    action: "opened",
    number: 412,
    pull_request: { title: "Retry failed webhook deliveries with backoff", user: { login: "mira-k" }, head: { ref: "retry-backoff" }, base: { ref: "main" }, additions: 184, deletions: 37 },
    repository: { full_name: "acme/api", private: true },
  }),
);
await send(
  github,
  "/github",
  ghHeaders("push", 3),
  JSON.stringify({
    ref: "refs/heads/main",
    before: "1f0c2a9",
    after: "8e4b7d1",
    pusher: { name: "dev-sam" },
    commits: [{ id: "8e4b7d1", message: "Merge pull request #412 from acme/retry-backoff", added: [], modified: ["src/webhooks/deliver.ts"] }],
  }),
);

const stripe = await inbox("Stripe · staging");
const events: [string, Record<string, unknown>][] = [
  ["customer.created", { id: "cus_DemoMira01", email: "mira@acme.example", name: "Mira K." }],
  ["checkout.session.completed", { id: "cs_test_demo_a1", amount_total: 4900, currency: "usd", customer: "cus_DemoMira01", mode: "subscription" }],
  ["invoice.paid", { id: "in_DemoA1b2", amount_paid: 4900, currency: "usd", customer: "cus_DemoMira01", billing_reason: "subscription_create" }],
  ["customer.subscription.updated", { id: "sub_DemoX9", status: "active", plan: { id: "pro_monthly", amount: 4900, interval: "month" } }],
  ["invoice.payment_failed", { id: "in_DemoC3d4", amount_due: 1900, currency: "usd", attempt_count: 2, next_payment_attempt: now + 86_400 }],
];
for (const [i, [type, object]] of events.entries()) {
  const body = JSON.stringify({ id: `evt_demo_${i + 1}`, object: "event", api_version: "2024-06-20", created: now + i, type, livemode: false, data: { object } });
  await send(stripe, "/webhooks/stripe", stripeHeaders(now + i, body), body);
}
const refund = JSON.stringify({ id: "evt_demo_6", object: "event", type: "charge.refunded", livemode: false, data: { object: { id: "ch_Demo77", amount_refunded: 1900, currency: "usd" } } });
await send(stripe, "/webhooks/stripe?retry=1", stripeHeaders(now + 9, refund, "whsec_some_other_endpoint"), refund);
await fetch(`${base}/api/inboxes/${stripe}/verify`, {
  method: "PUT",
  headers: { "content-type": "application/json", ...auth },
  body: JSON.stringify({ provider: "stripe", secret: DEMO_STRIPE_SECRET }),
});

console.log(`Seeded 3 inboxes at ${base}. Open it in a browser.`);
