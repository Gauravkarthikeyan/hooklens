import { Eraser, Reply, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api, captureUrl } from "../lib/api";
import { cn } from "../lib/cn";
import { navigate } from "../lib/router";
import type { Inbox } from "../lib/types";
import { useLiveRequests, type LiveStatus } from "../lib/useLiveRequests";
import { Button, IconButton } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { CopyButton } from "../ui/CopyButton";
import { Skeleton } from "../ui/Skeleton";
import { notify } from "../ui/toast";
import { EmptyInbox } from "./EmptyInbox";
import { RequestDetail } from "./RequestDetail";
import { RequestList } from "./RequestList";
import { ResponseSettingsDialog } from "./ResponseSettingsDialog";

const STATUS_TEXT: Record<LiveStatus, string> = { live: "Live", connecting: "Connecting", offline: "Offline" };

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

  // Open the newest request when nothing is selected yet.
  useEffect(() => {
    if (!requestId && requests?.[0]) navigate({ inboxId: inbox.id, requestId: requests[0].id }, true);
  }, [requestId, requests, inbox.id]);

  const clear = async () => {
    const { deleted } = await api.clear(inbox.id);
    await reload();
    onActivity();
    navigate({ inboxId: inbox.id }, true);
    notify("Inbox cleared", `${deleted} request${deleted === 1 ? "" : "s"} deleted.`);
  };

  const destroy = async () => {
    await api.deleteInbox(inbox.id);
    notify("Inbox deleted", inbox.name);
    onDeleted(inbox.id);
  };

  const r = inbox.response;
  const answers = `${r.status}${r.delayMs ? ` · ${(r.delayMs / 1000).toFixed(1)} s` : ""}`;

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col" aria-label={inbox.name}>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line px-5 py-3">
        <div className="min-w-0">
          <InboxName inbox={inbox} onChanged={onChanged} />
          <div className="mt-1 flex items-center gap-1">
            <code className="truncate font-mono text-xs text-muted">{captureUrl(inbox.id)}</code>
            <CopyButton text={captureUrl(inbox.id)} label="Copy capture URL" className="size-6" />
          </div>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs",
            status === "live" ? "border-ok/30 text-ok" : status === "offline" ? "border-danger/30 text-danger" : "border-line text-muted",
          )}
          role="status"
        >
          <span className={cn("size-1.5 rounded-full", status === "live" ? "bg-ok" : status === "offline" ? "bg-danger" : "animate-pulse bg-muted")} aria-hidden />
          {STATUS_TEXT[status]}
        </span>

        <div className="ml-auto flex items-center gap-1">
          <ResponseSettingsDialog
            inbox={inbox}
            onSaved={onChanged}
            trigger={
              <Button size="sm" variant="ghost">
                <Reply className="size-3.5" aria-hidden />
                Answers <span className="font-mono text-fg tabular-nums">{answers}</span>
              </Button>
            }
          />
          <ConfirmDialog
            trigger={
              <IconButton label="Clear all requests">
                <Eraser className="size-4" aria-hidden />
              </IconButton>
            }
            title="Clear this inbox?"
            description={`All ${requests?.length ?? 0} captured requests are deleted. The capture URL keeps working.`}
            confirmLabel="Clear requests"
            onConfirm={clear}
          />
          <ConfirmDialog
            trigger={
              <IconButton label="Delete inbox" className="hover:text-danger">
                <Trash2 className="size-4" aria-hidden />
              </IconButton>
            }
            title={`Delete “${inbox.name}”?`}
            description="The inbox, its capture URL and every request in it are gone for good. Senders still pointing at it will get a 404."
            confirmLabel="Delete inbox"
            onConfirm={destroy}
          />
        </div>
      </header>

      {requests === null ? (
        <div className="grid flex-1 grid-cols-[minmax(16rem,24rem)_1fr]">
          <div className="space-y-3 border-r border-line p-4">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-9" />
            ))}
          </div>
          <div />
        </div>
      ) : requests.length === 0 ? (
        <EmptyInbox inboxId={inbox.id} />
      ) : (
        <div className="grid min-h-0 flex-1 grid-rows-[minmax(12rem,40%)_1fr] md:grid-cols-[minmax(16rem,24rem)_1fr] md:grid-rows-1">
          <div className="flex min-h-0 flex-col border-b border-line md:border-b-0 md:border-r">
            <RequestList requests={requests} selectedId={requestId} onSelect={select} isFresh={isFresh} />
          </div>
          <div className="flex min-h-0 min-w-0 flex-col">
            {requestId ? (
              <RequestDetail
                key={requestId}
                requestId={requestId}
                onDeleted={(id) => {
                  remove(id);
                  onActivity();
                  navigate({ inboxId: inbox.id }, true);
                }}
              />
            ) : null}
          </div>
        </div>
      )}
    </section>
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
      className="-ml-1 h-7 rounded border border-accent bg-bg px-1 text-base font-semibold outline-none"
    />
  ) : (
    <h1>
      <button type="button" onClick={() => setEditing(true)} title="Rename" className="-ml-1 truncate rounded px-1 text-base font-semibold hover:bg-raised">
        {inbox.name}
      </button>
    </h1>
  );
}
