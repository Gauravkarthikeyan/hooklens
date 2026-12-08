import { Loader2, Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { textToBase64 } from "@/lib/format";
import type { CapturedRequest, ReplayResult } from "@/lib/types";
import { cn } from "@/lib/utils";
import { BodyViewer, KeyValueTable } from "./BodyViewer";

const targetKey = (inboxId: string) => `hooklens:replay-target:${inboxId}`;

function loadTarget(inboxId: string): string {
  try {
    return localStorage.getItem(targetKey(inboxId)) ?? "http://localhost:3000";
  } catch {
    return "http://localhost:3000";
  }
}

export function ReplayPanel({ request }: { request: CapturedRequest }) {
  const [target, setTarget] = useState(() => loadTarget(request.inboxId));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ReplayResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Only offered when the inbox knows the secret (it reports a signature verdict).
  const canResign = Boolean(request.signature);
  const [resign, setResign] = useState(canResign);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      localStorage.setItem(targetKey(request.inboxId), target);
    } catch {
      /* not remembered, fine */
    }
    try {
      setResult(await api.replay(request.id, target, canResign && resign));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setResult(null);
    } finally {
      setBusy(false);
    }
  };

  const ok = result?.status !== undefined && result.status < 400;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <form onSubmit={send} className="border-b p-5">
        <Label htmlFor="replay-target" className="text-xs text-muted-foreground">
          Send this request again to
        </Label>
        <div className="mt-2 flex gap-2">
          <Input
            id="replay-target"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            spellCheck={false}
            className="min-w-0 flex-1 font-mono"
            placeholder="http://localhost:3000"
          />
          <Button type="submit" disabled={busy || !target.trim()}>
            {busy ? <Loader2 className="animate-spin" /> : <Send />}
            Replay
          </Button>
        </div>
        <p className="mt-2 text-xs text-faint">
          Same method, headers and body. The path <span className="font-mono text-muted-foreground">{request.path}</span>
          {request.query && <span className="font-mono text-muted-foreground">?{request.query}</span>} is appended to the target.
        </p>
        {canResign && (
          <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-sm">
            <input type="checkbox" checked={resign} onChange={(e) => setResign(e.target.checked)} className="mt-0.5 size-4 accent-primary" />
            <span className="text-pretty">
              Re-sign with a fresh timestamp
              <span className="block text-xs text-faint">
                Uses this inbox's signing secret, so your handler's replay window (usually 5 minutes) doesn't reject an old capture.
              </span>
            </span>
          </label>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
        )}
      </form>

      {result && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-5 py-3 text-sm">
            {result.error ? (
              <span className="font-medium text-destructive">Couldn't reach it</span>
            ) : (
              <span className={cn("rounded-md px-2 py-0.5 font-mono font-medium tabular-nums", ok ? "bg-success/12 text-success" : "bg-destructive/12 text-destructive")}>
                {result.status} {result.statusText}
              </span>
            )}
            <span className="text-muted-foreground tabular-nums">{result.durationMs} ms</span>
            <span className="min-w-0 truncate font-mono text-xs text-faint">{result.url}</span>
          </div>
          {result.error ? (
            <p className="p-5 font-mono text-sm text-destructive/90">{result.error}</p>
          ) : (
            <div className="min-h-0 flex-1 overflow-auto">
              <BodyViewer bodyBase64={textToBase64(result.body ?? "")} contentType={null} />
              {result.truncated && <p className="px-5 pb-3 text-xs text-faint">Response truncated to 100 KB.</p>}
              <details className="border-t">
                <summary className="cursor-pointer px-5 py-2.5 text-xs text-muted-foreground hover:text-foreground">
                  Response headers ({result.headers?.length ?? 0})
                </summary>
                <KeyValueTable rows={result.headers ?? []} />
              </details>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
