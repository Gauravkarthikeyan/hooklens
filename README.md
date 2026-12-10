# hooklens

**Catch, inspect and replay webhooks.** Give Stripe, GitHub or Slack a hooklens
URL, watch every request land live, then replay it against your localhost as
many times as you need.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/inbox-light.png">
  <img alt="hooklens showing a Stripe inbox: a live list of webhook requests labelled by event (charge.refunded, invoice.payment_failed, invoice.paid…) each with a green signature shield except a red one on a charge.refunded signed with the wrong secret, and the selected invoice.payment_failed event marked "Stripe signature valid" above its JSON body" src="docs/inbox-dark.png">
</picture>

Every time I wired up a webhook I ended up with the same loop: trigger an event
in some dashboard, `console.log` the body, fix a bug, trigger the event again.
hooklens breaks that loop. It records the request once, shows you exactly what
was sent, and lets you fire that same request at your dev server again and
again while you fix the handler.

It's one small Node process with a SQLite file. No account, no third-party
service holding your payloads.

## What it does

- **Inboxes with their own URL.** Anything sent to `/h/<inbox>/any/path` is
  recorded: method, path, query, every header, and the exact body bytes.
- **Live.** New requests appear the moment they arrive (Server-Sent Events), no
  refresh. Each one is labelled with its event (`invoice.paid`,
  `pull_request · opened`, `push`…) so a list of identical `POST /webhooks` rows
  is still readable.
- **A body viewer that knows what it's looking at.** JSON opens as a
  collapsible tree (deep objects start folded, with a key count), or
  pretty-printed and highlighted, even when it arrives as `text/plain`. Form
  posts become a table, binary gets a hex dump.
- **Replay.** Re-send any request to `http://localhost:3000` (or anywhere) with
  the same method, headers and body, and see what your server answered.
  Signed with a fresh timestamp if you like, so a Stripe event from an hour
  ago still gets past your handler's replay window.
- **Signature checks.** Give an inbox your Stripe, GitHub or Slack signing
  secret and every request gets a verdict, with the reason when it fails:
  wrong secret, missing header, a `v0`-only Stripe header, or a timestamp too
  far from arrival. It answers the question I always end up asking at 1 a.m.:
  is my handler wrong, or was this request never signed with that secret?
- **Search inside payloads.** Type a customer id or an order number and the
  list narrows to requests whose body, headers or path contain it.
- **Copy as curl** (one click, including binary bodies) or **download a whole
  inbox as JSON** to attach to a bug report.
- **Control the response.** Make an inbox answer `500`, `204`, a custom body, or
  wait 8 seconds before answering, to see how a sender retries.
- **Made for the keyboard.** <kbd>⌘</kbd><kbd>K</kbd> jumps to any inbox,
  <kbd>j</kbd>/<kbd>k</kbd> move through requests, <kbd>/</kbd> filters,
  <kbd>?</kbd> lists the rest.
- **Small things:** requests grouped by day, a requests-per-minute strip for
  the last half hour, a resizable list/detail split, inline rename, a
  one-click test request on empty inboxes, light/dark/system themes, works on
  a phone.

| Replay to localhost | Form bodies |
|---|---|
| ![The replay tab for a six-minute-old Stripe invoice.paid event: "Re-sign with a fresh timestamp" is ticked and the local handler answered 200 OK in 4 ms](docs/replay.png) | ![A Slack slash command shown as a table of form fields](docs/form.png) |

| Headers | What the inbox answers |
|---|---|
| ![All 14 headers of a GitHub pull_request delivery, including x-github-event and x-hub-signature-256](docs/headers.png) | ![The response settings dialog with the slow 8 second preset selected](docs/settings.png) |

![A Stripe charge.refunded event flagged red: "Stripe signature invalid. No v1 signature matches this secret", with green shields on the five correctly signed events above it in the list](docs/signatures.png)

| Jump anywhere with ⌘K | First run |
|---|---|
| ![The command palette listing the three inboxes with their request counts, plus actions and theme switches](docs/palette.png) | ![The welcome screen: a short pitch, three steps, and a still of a live inbox](docs/welcome.png) |

<img alt="hooklens on a phone: the inbox header, the live request list and a request's details stacked vertically" src="docs/phone.png" width="300">

## Quick start

You need Node 22.13 or newer (it uses Node's built-in SQLite, so there is
nothing native to compile).

```sh
git clone https://github.com/Gauravkarthikeyan/hooklens
cd hooklens
npm ci
npm run build
npm start                 # http://localhost:8787
```

Want something to click around in first? With the server running:

```sh
npm run demo              # 3 inboxes of fake Stripe, GitHub and Slack webhooks
```

### Docker

```sh
docker build -t hooklens .
docker run -p 8787:8787 -v hooklens-data:/data hooklens
```

The database lives in `/data`, so the volume keeps your requests across restarts.
CI builds this image on every push and checks that the container starts and
captures a webhook.

### Getting webhooks from the internet

Stripe and GitHub can't reach your laptop's `localhost:8787`. Either run
hooklens on a server, or put a tunnel in front of it (for example
`cloudflared tunnel --url http://localhost:8787`) and give the sender the
tunnel's URL plus `/h/<inbox>`. If it's reachable from the internet, set
`HOOKLENS_TOKEN` so only you can open the UI.

## Configuration

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `8787` | Port for the UI, the API and the capture URLs |
| `HOOKLENS_DB` | `hooklens.db` | Path of the SQLite file |
| `HOOKLENS_TOKEN` | unset | Protects the UI and `/api/*`. Capture URLs stay open, since senders can't log in |
| `HOOKLENS_MAX_PER_INBOX` | `500` | Older requests are deleted once an inbox holds more |

Bodies over 1 MB are rejected with `413`.

## API

Everything the UI does goes through a small JSON API, so you can script it.
With `HOOKLENS_TOKEN` set, send `Authorization: Bearer <token>`.

| Method | Path | |
|---|---|---|
| `ANY` | `/h/:inbox/*` | Capture. Answers with the inbox's configured response |
| `GET` `POST` | `/api/inboxes` | List inboxes / create one (`{"name": "..."}`) |
| `GET` `PATCH` `DELETE` | `/api/inboxes/:id` | Read, rename, delete |
| `PUT` | `/api/inboxes/:id/response` | `{"status", "contentType", "body", "delayMs"}` |
| `PUT` | `/api/inboxes/:id/verify` | `{"provider": "stripe" \| "github" \| "slack", "secret"}`, or `{"provider": null}` to turn off |
| `GET` `DELETE` | `/api/inboxes/:id/requests` | List (newest first, `?limit=&before=&q=`) / clear. `q` searches path, query, method, headers and body |
| `GET` | `/api/inboxes/:id/export` | Every request with its body, oldest first, as a JSON download |
| `GET` | `/api/inboxes/:id/stream` | Server-Sent Events: one `request` event per capture |
| `GET` `DELETE` | `/api/requests/:id` | Full request (body as base64) / delete |
| `POST` | `/api/requests/:id/replay` | `{"target": "http://localhost:3000", "resign": false}` (`resign` needs a signing secret on the inbox) |

```sh
curl -s localhost:8787/api/inboxes -d '{"name":"stripe"}'
# {"id":"kV4z_Ru6XHrS","name":"stripe",...}
curl -s -X POST localhost:8787/h/kV4z_Ru6XHrS/hooks -d '{"type":"ping"}'
```

## How it works

```text
 sender ──POST /h/<inbox>/path──▶ capture ──▶ SQLite (requests table)
                                     │
                                     └──▶ event hub ──SSE──▶ every open browser tab
 browser ──/api/requests/:id/replay──▶ fetch(target + path) ──▶ your dev server
```

- **Server:** [Hono](https://hono.dev) on Node, `node:sqlite` for storage. One
  process serves the capture URLs, the API and the built frontend.
- **Bodies are stored as bytes** (a SQLite BLOB), not as text, so signatures can
  be checked against exactly what was sent and binary payloads survive.
- **Replay drops hop-by-hop headers** (`host`, `content-length`, `connection`…)
  and keeps everything else, including signature headers, so your handler can
  verify the original signature against the original raw body. Stripe and
  Slack signatures carry a timestamp, though, so replaying anything older than
  5 minutes fails a correct handler. If the inbox has a signing secret,
  **Re-sign with a fresh timestamp** swaps in a new signature made with that
  secret at replay time; the body is sent byte for byte as captured.
- **Signatures are checked when you look, not when the request lands.** The
  verdict is computed from the stored raw bytes each time the list or a request
  is read, so changing the secret re-checks history. Timestamps are judged
  against when hooklens *received* the request, not against now, so a
  week-old capture still tells you whether it was valid on arrival. Each
  scheme follows the provider's docs and the tests use GitHub's and Slack's
  published examples: Stripe signs `t.body` and only `v1` entries count (any
  of several, for rolled secrets); GitHub signs the body (`sha256=`); Slack
  signs `v0:timestamp:body`. All three are HMAC-SHA256, compared in constant
  time, with Stripe's and Slack's 5-minute window.
- **Frontend:** React 19, Vite, Tailwind CSS v4 and
  [shadcn/ui](https://ui.shadcn.com) (Radix underneath) for dialogs, tabs,
  the command palette, resizable panes and toasts. The components are
  re-themed rather than used stock: a blue-black "scope" dark theme with one
  signal-amber accent, warm paper for light, Bricolage Grotesque for headings
  and IBM Plex for everything you read. The theme is applied before first
  paint, so there's no white flash in dark mode.

## Development

```sh
npm run dev        # API on :8787 with reload, UI on Vite's dev server (proxied)
npm test           # 50 tests: capture, API, auth, replay, retention, signatures, formatters
npm run typecheck
```

## Limitations

- One process, one SQLite file. Fine for a team's webhooks; it's not built to
  ingest thousands of requests per second.
- The live stream doesn't replay what you missed while disconnected; the list
  reloads when you reopen an inbox.
- Signing secrets are stored in plain text in the SQLite file (the API only
  ever returns their last four characters). Protect the file like you'd
  protect a `.env`.
- Capture URLs are unauthenticated by design. Anyone with the URL can post to
  it, and anyone with `HOOKLENS_TOKEN` can read everything.

## License

MIT
