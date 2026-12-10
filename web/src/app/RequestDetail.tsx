import { ShieldAlert, ShieldCheck, Trash2 } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { Confirm, CopyButton, IconAction, MethodPill } from "@/components/bits";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, captureUrl } from "@/lib/api";
import { bytes, clockTime, fullUrl, relativeTime, toCurl } from "@/lib/format";
import type { CapturedRequest } from "@/lib/types";
import { BodyViewer, KeyValueTable } from "./BodyViewer";
import { PROVIDER_NAME } from "./VerifyDialog";

// Only mounted when the Replay tab is open.
const ReplayPanel = lazy(() => import("./ReplayPanel").then((m) => ({ default: m.ReplayPanel })));

export function RequestDetail({ requestId, onDeleted }: { requestId: string; onDeleted: (id: string) => void }) {
  const [req, setReq] = useState<CapturedRequest | null>(null);
  const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState("body");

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

  if (missing) return <p className="m-auto p-8 text-sm text-muted-foreground">This request was deleted or trimmed by retention.</p>;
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
    toast.success("Request deleted");
    onDeleted(req.id);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b px-5 pb-4 pt-5">
        <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
          <MethodPill method={req.method} className="mt-0.5 h-6 text-xs" />
          <div className="min-w-0 flex-1">
            {req.hint && <p className="font-display text-base font-semibold tracking-tight">{req.hint}</p>}
            <p className="break-all font-mono text-sm leading-6 text-muted-foreground">{url}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1 max-sm:w-full max-sm:justify-end">
            <CopyButton text={toCurl(req, url)} label="Copy as curl" showLabel />
            <Confirm
              trigger={
                <IconAction label="Delete request" className="hover:text-destructive">
                  <Trash2 />
                </IconAction>
              }
              title="Delete this request?"
              description="It's removed from the inbox for good. Replays you already sent aren't affected."
              action="Delete"
              onConfirm={remove}
            />
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 overflow-hidden rounded-lg border bg-card text-xs sm:grid-cols-4">
          {meta.map(([k, v], i) => (
            <div key={k} className={`min-w-0 px-3 py-2 ${i > 0 ? "sm:border-l" : ""} ${i % 2 ? "max-sm:border-l" : ""} ${i > 1 ? "max-sm:border-t" : ""}`}>
              <dt className="text-faint">{k}</dt>
              <dd className="mt-0.5 truncate font-mono text-foreground tabular-nums" title={v}>
                {v}
              </dd>
            </div>
          ))}
        </dl>
        {req.signature && (
          <div
            role="status"
            className={`mt-3 flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm ${
              req.signature.valid ? "border-success/30 bg-success/8" : "border-destructive/30 bg-destructive/8"
            }`}
          >
            {req.signature.valid ? <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /> : <ShieldAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />}
            <p className="text-pretty">
              <span className={`font-medium ${req.signature.valid ? "text-success" : "text-destructive"}`}>
                {PROVIDER_NAME[req.signature.provider]} signature {req.signature.valid ? "valid" : "invalid"}.
              </span>{" "}
              <span className="text-muted-foreground">{req.signature.reason}</span>
            </p>
          </div>
        )}
      </div>

      <Tabs value={tab} onValueChange={setTab} className="min-h-0 flex-1 gap-0">
        <TabsList variant="line" className="h-10 w-full justify-start rounded-none border-b px-3">
          {(["body", "headers", "query", "replay"] as const).map((t) => (
            <TabsTrigger key={t} value={t} className="flex-none px-3 capitalize after:bg-primary">
              {t}
              {t === "headers" && <span className="text-xs text-faint tabular-nums">{req.headers.length}</span>}
              {t === "query" && query.length > 0 && <span className="text-xs text-faint tabular-nums">{query.length}</span>}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="body" className="flex min-h-0 flex-col">
          <BodyViewer bodyBase64={req.bodyBase64} contentType={req.contentType} />
        </TabsContent>
        <TabsContent value="headers" className="min-h-0 overflow-auto">
          <KeyValueTable rows={req.headers} />
        </TabsContent>
        <TabsContent value="query" className="min-h-0 overflow-auto">
          <KeyValueTable rows={query} empty="No query string on this request." />
        </TabsContent>
        <TabsContent value="replay" className="flex min-h-0 flex-col">
          <Suspense fallback={<Skeleton className="m-4 h-40" />}>
            <ReplayPanel request={req} />
          </Suspense>
        </TabsContent>
      </Tabs>
    </div>
  );
}
