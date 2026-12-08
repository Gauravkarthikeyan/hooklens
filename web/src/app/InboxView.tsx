import { Download, Eraser, Reply, ShieldCheck, ShieldOff, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Confirm, CopyButton, IconAction, InboxGlyph } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api, captureUrl } from "@/lib/api";
import { navigate } from "@/lib/router";
import type { Inbox, RequestSummary } from "@/lib/types";
import { useLiveRequests, type LiveStatus } from "@/lib/useLiveRequests";
import { cn } from "@/lib/utils";
import { EmptyInbox } from "./EmptyInbox";
import { RequestDetail } from "./RequestDetail";
import { RequestList } from "./RequestList";
import { ResponseSettingsDialog } from "./ResponseSettingsDialog";
import { PROVIDER_NAME, VerifyDialog, detectProvider } from "./VerifyDialog";

const STATUS_TEXT: Record<LiveStatus, string> = { live: "Live", connecting: "Connecting", offline: "Offline" };

const wide = () => window.matchMedia("(min-width: 768px)");
function useWide(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = wide();
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => wide().matches,
  );
}

export function InboxView({
  inbox,
  requestId,
  onChanged,
  onDeleted,
  onActivity,
}: {
  inbox: Inbox;
  requestId?: string;
  onChanged: (i: Inbox) => void;
  onDeleted: (id: string) => void;
  /** A request arrived or was removed; the sidebar's counts are stale. */
  onActivity: () => void;
}) {
  const { requests, status, remove, reload, isFresh } = useLiveRequests(inbox.id, onActivity);
  const select = (id: string) => navigate({ inboxId: inbox.id, requestId: id });
  const isWide = useWide();

  // A new secret changes every verdict: refetch whenever it changes (not on mount).
  const verifyKey = inbox.verify ? `${inbox.verify.provider}${inbox.verify.secretHint}` : "off";
  const prevKey = useRef(verifyKey);
  useEffect(() => {
    if (verifyKey === prevKey.current) return;
    prevKey.current = verifyKey;
    void reload();
  }, [verifyKey, reload]);

  // Open the newest request when nothing is selected yet.
  useEffect(() => {
    if (!requestId && requests?.[0]) navigate({ inboxId: inbox.id, requestId: requests[0].id }, true);
  }, [requestId, requests, inbox.id]);

  const clear = async () => {
    const { deleted } = await api.clear(inbox.id);
    await reload();
    onActivity();
    navigate({ inboxId: inbox.id }, true);
    toast.success("Inbox cleared", { description: `${deleted} request${deleted === 1 ? "" : "s"} deleted.` });
  };

  const destroy = async () => {
    await api.deleteInbox(inbox.id);
    toast.success("Inbox deleted", { description: inbox.name });
    onDeleted(inbox.id);
  };

  const download = async () => {
    try {
      const { name, blob } = await api.exportInbox(inbox.id);
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (err) {
      toast.error("Export failed", { description: err instanceof Error ? err.message : String(err) });
    }
  };

  const r = inbox.response;
  const answers = `${r.status}${r.delayMs ? ` · ${(r.delayMs / 1000).toFixed(1)} s` : ""}`;
  const url = captureUrl(inbox.id);

  const list = <RequestList inboxId={inbox.id} requests={requests} selectedId={requestId} onSelect={select} isFresh={isFresh} />;
  const detail = requestId ? (
    <RequestDetail
      key={`${requestId}:${verifyKey}`}
      requestId={requestId}
      onDeleted={(id) => {
        remove(id);
        onActivity();
        navigate({ inboxId: inbox.id }, true);
      }}
    />
  ) : null;

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col" aria-label={inbox.name}>
      <header className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b px-5 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <InboxGlyph id={inbox.id} name={inbox.name} className="size-9 rounded-lg text-base" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <InboxName inbox={inbox} onChanged={onChanged} />
              <LiveBadge status={status} />
            </div>
            <div className="flex items-center gap-0.5">
              <code className="truncate font-mono text-xs text-muted-foreground">{url}</code>
              <CopyButton text={url} label="Copy capture URL" className="size-6" />
            </div>
          </div>
        </div>

        {requests && requests.length > 0 && <ActivityStrip requests={requests} />}

        <div className="ml-auto flex items-center gap-1">
          <VerifyDialog
            inbox={inbox}
            detected={detectProvider(requests?.[0]?.headers)}
            onSaved={onChanged}
            trigger={
              <Button size="sm" variant="outline" className="gap-1.5">
                {inbox.verify ? <ShieldCheck className="text-success" /> : <ShieldOff className="text-faint" />}
                {inbox.verify ? PROVIDER_NAME[inbox.verify.provider] : "Signatures"}
              </Button>
            }
          />
          <ResponseSettingsDialog
            inbox={inbox}
            onSaved={onChanged}
            trigger={
              <Button size="sm" variant="outline" className="gap-1.5">
                <Reply />
                Answers
                <span className="font-mono text-primary tabular-nums">{answers}</span>
              </Button>
            }
          />
          <IconAction label="Download as JSON" onClick={() => void download()} disabled={!requests?.length}>
            <Download />
          </IconAction>
          <Confirm
            trigger={
              <IconAction label="Clear all requests">
                <Eraser />
              </IconAction>
            }
            title="Clear this inbox?"
            description={`All ${requests?.length ?? 0} captured requests are deleted. The capture URL keeps working.`}
            action="Clear requests"
            onConfirm={clear}
          />
          <Confirm
            trigger={
              <IconAction label="Delete inbox" className="hover:text-destructive">
                <Trash2 />
              </IconAction>
            }
            title={`Delete “${inbox.name}”?`}
            description="The inbox, its capture URL and every request in it are gone for good. Senders still pointing at it will get a 404."
            action="Delete inbox"
            onConfirm={destroy}
          />
        </div>
      </header>

      {requests === null ? (
        <div className="grid flex-1 grid-cols-[minmax(16rem,24rem)_1fr]">
          <div className="space-y-3 border-r p-4">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
          <div />
        </div>
      ) : requests.length === 0 ? (
        <EmptyInbox inboxId={inbox.id} />
      ) : isWide ? (
        <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
          <ResizablePanel defaultSize="32" minSize="20" maxSize="55" className="flex min-h-0 flex-col">
            {list}
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel minSize="35" className="flex min-h-0 min-w-0 flex-col">
            {detail}
          </ResizablePanel>
        </ResizablePanelGroup>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(12rem,40%)_1fr]">
          <div className="flex min-h-0 flex-col border-b">{list}</div>
          <div className="flex min-h-0 min-w-0 flex-col">{detail}</div>
        </div>
      )}
    </section>
  );
}

function LiveBadge({ status }: { status: LiveStatus }) {
  return (
    <span
      role="status"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium",
        status === "live" ? "bg-success/12 text-success" : status === "offline" ? "bg-destructive/12 text-destructive" : "bg-muted text-muted-foreground",
      )}
    >
      <span className="relative flex size-1.5" aria-hidden>
        {status === "live" && <span className="absolute inline-flex size-full animate-ping rounded-full bg-success/70" />}
        <span className={cn("relative size-1.5 rounded-full", status === "live" ? "bg-success" : status === "offline" ? "bg-destructive" : "animate-pulse bg-muted-foreground")} />
      </span>
      {STATUS_TEXT[status]}
    </span>
  );
}

const BUCKETS = 30;

/** Requests per minute over the last half hour, as small bars. */
function ActivityStrip({ requests }: { requests: RequestSummary[] }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);
  const counts = useMemo(() => {
    const out = new Array<number>(BUCKETS).fill(0);
    for (const r of requests) {
      const ago = Math.floor((now - r.receivedAt) / 60_000);
      if (ago >= 0 && ago < BUCKETS) out[BUCKETS - 1 - ago]! += 1;
    }
    return out;
  }, [requests, now]);
  const total = counts.reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...counts);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="hidden items-end gap-3 lg:flex" aria-label={`${total} requests in the last 30 minutes`}>
          <div className="flex h-7 items-end gap-[2px]" aria-hidden>
            {counts.map((c, i) => (
              <span
                key={i}
                className={cn("w-[3px] rounded-[1px]", c ? "bg-primary" : "bg-border")}
                style={{ height: c ? `${Math.max(18, (c / max) * 100)}%` : "12%", opacity: c ? 0.45 + 0.55 * (c / max) : 1 }}
              />
            ))}
          </div>
          <div className="text-xs leading-tight">
            <p className="font-mono text-foreground tabular-nums">{total}</p>
            <p className="text-faint">last 30 min</p>
          </div>
        </div>
      </TooltipTrigger>
      <TooltipContent>Requests per minute, last 30 minutes</TooltipContent>
    </Tooltip>
  );
}

/** Click the name to rename it; Enter saves, Escape cancels. */
function InboxName({ inbox, onChanged }: { inbox: Inbox; onChanged: (i: Inbox) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(inbox.name);
  const save = async () => {
    setEditing(false);
    const name = value.trim();
    if (!name || name === inbox.name) return setValue(inbox.name);
    onChanged(await api.renameInbox(inbox.id, name));
  };
  return editing ? (
    <input
      autoFocus
      aria-label="Inbox name"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") void save();
        if (e.key === "Escape") {
          setValue(inbox.name);
          setEditing(false);
        }
      }}
      className="-ml-1 h-7 rounded-md border border-ring bg-background px-1 font-display text-lg font-semibold outline-none ring-3 ring-ring/20"
    />
  ) : (
    <h1>
      <button
        type="button"
        onClick={() => setEditing(true)}
        title="Rename"
        className="-ml-1 truncate rounded-md px-1 font-display text-lg font-semibold tracking-tight hover:bg-accent"
      >
        {inbox.name}
      </button>
    </h1>
  );
}
