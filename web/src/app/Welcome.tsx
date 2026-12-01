import { ArrowRight, Eye, RotateCcw, Timer } from "lucide-react";
import { Button } from "../ui/Button";

const POINTS = [
  { icon: Eye, title: "See everything", text: "Method, path, query, every header and the exact body bytes, JSON pretty-printed." },
  { icon: RotateCcw, title: "Replay to localhost", text: "Send any captured request to your dev server as many times as you like." },
  { icon: Timer, title: "Answer like you mean it", text: "Return 500s, empty replies or slow responses to test a sender's retries." },
];

export function Welcome({ hasInboxes, onCreate, creating }: { hasInboxes: boolean; onCreate: () => void; creating: boolean }) {
  return (
    <div className="m-auto w-full max-w-2xl px-6 py-12">
      <h1 className="text-3xl font-semibold text-balance">{hasInboxes ? "Pick an inbox, or start a new one" : "Catch your first webhook"}</h1>
      <p className="mt-3 max-w-lg text-muted text-pretty">
        An inbox is a URL that records every request sent to it. Give it to Stripe, GitHub, Slack or your own service and watch the requests arrive live.
      </p>
      <Button variant="primary" className="mt-6" onClick={onCreate} disabled={creating}>
        Create an inbox
        <ArrowRight className="size-4" aria-hidden />
      </Button>
      <ul className="mt-12 grid gap-6 sm:grid-cols-3">
        {POINTS.map(({ icon: Icon, title, text }) => (
          <li key={title}>
            <Icon className="size-5 text-accent" aria-hidden />
            <h2 className="mt-3 text-sm font-medium">{title}</h2>
            <p className="mt-1 text-sm text-muted text-pretty">{text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
