import { ArrowRight } from "lucide-react";
import { MethodPill } from "@/components/bits";
import { Button } from "@/components/ui/button";

const STEPS = [
  { n: "01", title: "Get a URL", text: "Each inbox is a capture URL that records every request sent to it, any method, any path." },
  { n: "02", title: "Point a sender at it", text: "Stripe, GitHub, Slack, a cron job, your own service. Requests show up the moment they land." },
  { n: "03", title: "Replay it locally", text: "Send any captured request to localhost again, and answer with 500s or slow replies to test retries." },
];

const PREVIEW = [
  { method: "POST", path: "/stripe", hint: "invoice.paid", ago: "just now" },
  { method: "POST", path: "/github", hint: "push", ago: "12s ago" },
  { method: "POST", path: "/slack/events", hint: "app_mention", ago: "1m ago" },
  { method: "GET", path: "/health", hint: null, ago: "4m ago" },
];

export function Welcome({ hasInboxes, onCreate, creating }: { hasInboxes: boolean; onCreate: () => void; creating: boolean }) {
  return (
    <div className="m-auto grid w-full max-w-5xl items-center gap-12 px-6 py-12 lg:grid-cols-[1fr_22rem]">
      <div>
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-primary">Webhook inspector</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          {hasInboxes ? "Pick an inbox, or open a new one." : "See exactly what hit your endpoint."}
        </h1>
        <p className="mt-4 max-w-lg text-muted-foreground text-pretty">
          hooklens gives you a URL, records every request sent to it, and lets you send them again to your dev server. Self-hosted, one process, one SQLite file.
        </p>
        <Button size="lg" className="mt-7" onClick={onCreate} disabled={creating}>
          Create an inbox
          <ArrowRight />
        </Button>
        <ol className="mt-12 grid gap-6 border-t pt-8 sm:grid-cols-3">
          {STEPS.map((s) => (
            <li key={s.n}>
              <p className="font-mono text-xs text-faint">{s.n}</p>
              <h2 className="mt-2 text-sm font-semibold">{s.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground text-pretty">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>

      {/* A still of what an inbox looks like, so the first screen isn't just words. */}
      <figure aria-hidden className="hidden overflow-hidden rounded-xl border bg-card shadow-[0_24px_60px_-30px_rgb(0_0_0/0.45)] lg:block">
        <div className="flex items-center gap-2 border-b px-4 py-2.5">
          <span className="size-1.5 rounded-full bg-success" />
          <span className="text-xs font-medium text-success">Live</span>
          <span className="ml-auto font-mono text-[11px] text-faint">/h/k3x9…</span>
        </div>
        <ul>
          {PREVIEW.map((r, i) => (
            <li key={r.path} className={`flex items-center gap-3 border-b border-border/60 px-4 py-2.5 last:border-0 ${i === 0 ? "bg-primary/8" : ""}`}>
              <MethodPill method={r.method} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-mono text-[13px]">{r.path}</span>
                <span className="block text-xs text-faint">
                  {r.hint && <span className="font-mono text-primary/90">{r.hint} · </span>}
                  {r.ago}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </figure>
    </div>
  );
}
