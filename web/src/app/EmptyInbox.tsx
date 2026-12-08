import { Radio, Zap } from "lucide-react";
import { useState } from "react";
import { CopyButton } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { captureUrl } from "@/lib/api";

const SAMPLE = {
  type: "invoice.paid",
  id: "evt_1Q2w3E4r5T6y",
  created: 1764547200,
  data: { object: { id: "in_9Hk2", customer: "cus_Mira", amount_paid: 4900, currency: "usd" } },
};

export function EmptyInbox({ inboxId }: { inboxId: string }) {
  const url = captureUrl(inboxId);
  const curl = `curl -X POST ${url}/payments \\\n  -H 'content-type: application/json' \\\n  -d '{"type":"invoice.paid","amount":4900}'`;
  const [sending, setSending] = useState(false);

  const sendTest = async () => {
    setSending(true);
    try {
      await fetch(`${url}/payments?source=hooklens-test`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-test-event": "true" },
        body: JSON.stringify(SAMPLE),
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="m-auto w-full max-w-xl px-6 py-12">
      <div className="flex items-center gap-2 text-sm font-medium text-success">
        <span className="relative flex size-2.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-success/60" />
          <span className="relative inline-flex size-2.5 rounded-full bg-success" />
        </span>
        Listening
      </div>
      <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-balance">Waiting for the first request</h2>
      <p className="mt-2 text-sm text-muted-foreground text-pretty">
        Point any webhook at this URL. Every request shows up here the moment it lands: method, headers, body, all of it.
      </p>

      <div className="mt-6 flex items-center gap-2 rounded-lg border bg-card py-1 pl-4 pr-1 shadow-xs">
        <Radio className="size-4 shrink-0 text-primary" aria-hidden />
        <code className="min-w-0 flex-1 truncate font-mono text-sm">{url}</code>
        <CopyButton text={url} label="Copy URL" showLabel />
      </div>

      <p className="mt-6 text-xs font-medium text-muted-foreground">Or from a terminal</p>
      <div className="relative mt-2 rounded-lg border bg-card">
        <pre className="overflow-x-auto p-4 pr-12 font-mono text-[13px] leading-relaxed text-foreground/90">{curl}</pre>
        <CopyButton text={curl} label="Copy command" className="absolute right-2 top-2" />
      </div>

      <Button className="mt-6" onClick={sendTest} disabled={sending}>
        <Zap />
        Send a test request
      </Button>
    </div>
  );
}
