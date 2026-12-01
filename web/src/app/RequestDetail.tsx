import { Tabs } from "@base-ui/react/tabs";
import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api, captureUrl } from "../lib/api";
import { bytes, clockTime, fullUrl, relativeTime, toCurl } from "../lib/format";
import type { CapturedRequest } from "../lib/types";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { CopyButton } from "../ui/CopyButton";
import { IconButton } from "../ui/Button";
import { MethodBadge } from "../ui/MethodBadge";
import { Skeleton } from "../ui/Skeleton";
import { notify } from "../ui/toast";
import { BodyViewer, KeyValueTable } from "./BodyViewer";
import { ReplayPanel } from "./ReplayPanel";

const TABS = ["body", "headers", "query", "replay"] as const;

export function RequestDetail({ requestId, onDeleted }: { requestId: string; onDeleted: (id: string) => void }) {
  const [req, setReq] = useState<CapturedRequest | null>(null);
  const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]>("body");

  useEffect(() => {
    let live = true;
    setReq(null);
    setMissing(false);
    api
      .request(requestId)
      .then((r) => live && setReq(r))
      .catch(() => live && setMissing(true));
    return () => {
      live = false;
    };
  }, [requestId]);

  if (missing) return <p className="m-auto p-8 text-sm text-muted">This request was deleted or trimmed by retention.</p>;
  if (!req) {
    return (
      <div className="space-y-4 p-6" aria-label="Loading request">
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-16" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  const url = fullUrl(captureUrl(req.inboxId), req);
  const query = [...new URLSearchParams(req.query).entries()];
  const meta: [string, string][] = [
    ["Received", `${clockTime(req.receivedAt)} · ${relativeTime(req.receivedAt)}`],
    ["From", req.ip ?? "unknown"],
    ["Size", bytes(req.bodySize)],
    ["Type", req.contentType ?? "none"],
  ];

  const remove = async () => {
    await api.deleteRequest(req.id);
    notify("Request deleted");
    onDeleted(req.id);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-line px-5 pb-4 pt-5">
        <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
          <MethodBadge method={req.method} className="mt-0.5 w-auto text-sm" />
          <p className="min-w-0 flex-1 break-all font-mono text-sm leading-6">{url}</p>
          <div className="flex shrink-0 items-center gap-1 max-sm:w-full max-sm:justify-end">
            <CopyButton text={toCurl(req, url)} label="Copy as curl" showLabel />
            <ConfirmDialog
              trigger={
                <IconButton label="Delete request">
                  <Trash2 className="size-4" aria-hidden />
                </IconButton>
              }
              title="Delete this request?"
              description="It's removed from the inbox for good. Replays you already sent aren't affected."
              confirmLabel="Delete"
              onConfirm={remove}
            />
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:grid-cols-4">
          {meta.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-faint">{k}</dt>
              <dd className="mt-0.5 truncate font-mono text-fg tabular-nums" title={v}>
                {v}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <Tabs.Root value={tab} onValueChange={(v) => setTab(v as (typeof TABS)[number])} className="flex min-h-0 flex-1 flex-col">
        <Tabs.List className="relative flex gap-1 border-b border-line px-3">
          {TABS.map((t) => (
            <Tabs.Tab
              key={t}
              value={t}
              className="relative px-3 py-2.5 text-sm capitalize text-muted transition-colors duration-150 hover:text-fg data-[selected]:text-fg"
            >
              {t}
              {t === "headers" && <span className="ml-1.5 text-xs text-faint tabular-nums">{req.headers.length}</span>}
              {t === "query" && query.length > 0 && <span className="ml-1.5 text-xs text-faint tabular-nums">{query.length}</span>}
            </Tabs.Tab>
          ))}
          <Tabs.Indicator className="absolute bottom-[-1px] left-[var(--active-tab-left)] h-0.5 w-[var(--active-tab-width)] bg-accent transition-[left,width] duration-150" />
        </Tabs.List>
        <Tabs.Panel value="body" className="flex min-h-0 flex-1 flex-col">
          <BodyViewer bodyBase64={req.bodyBase64} contentType={req.contentType} />
        </Tabs.Panel>
        <Tabs.Panel value="headers" className="min-h-0 flex-1 overflow-auto">
          <KeyValueTable rows={req.headers} />
        </Tabs.Panel>
        <Tabs.Panel value="query" className="min-h-0 flex-1 overflow-auto">
          <KeyValueTable rows={query} empty="No query string on this request." />
        </Tabs.Panel>
        <Tabs.Panel value="replay" className="flex min-h-0 flex-1 flex-col">
          <ReplayPanel request={req} />
        </Tabs.Panel>
      </Tabs.Root>
    </div>
  );
}
