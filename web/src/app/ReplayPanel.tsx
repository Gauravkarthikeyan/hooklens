import { Loader2, Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api } from "../lib/api";
import { cn } from "../lib/cn";
import type { CapturedRequest, ReplayResult } from "../lib/types";
import { Button } from "../ui/Button";
import { textToBase64 } from "../lib/format";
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
      setResult(await api.replay(request.id, target));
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
      <form onSubmit={send} className="border-b border-line p-5">
        <label htmlFor="replay-target" className="text-xs font-medium text-muted">
          Send this request again to
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id="replay-target"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            spellCheck={false}
            className="h-9 min-w-0 flex-1 rounded-md border border-line bg-bg px-3 font-mono text-sm outline-none transition-colors focus:border-accent"
            placeholder="http://localhost:3000"
          />
          <Button variant="primary" type="submit" disabled={busy || !target.trim()}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}
            Replay
          </Button>
        </div>
        <p className="mt-2 text-xs text-faint">
          Same method, headers and body. The path <span className="font-mono text-muted">{request.path}</span>
          {request.query && <span className="font-mono text-muted">?{request.query}</span>} is appended to the target.
        </p>
        {error && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        )}
      </form>

      {result && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-5 py-3 text-sm">
            {result.error ? (
              <span className="font-medium text-danger">Couldn't reach it</span>
            ) : (
              <span className={cn("font-mono font-medium tabular-nums", ok ? "text-ok" : "text-danger")}>
                {result.status} {result.statusText}
              </span>
            )}
            <span className="text-muted tabular-nums">{result.durationMs} ms</span>
            <span className="min-w-0 truncate font-mono text-xs text-faint">{result.url}</span>
          </div>
          {result.error ? (
            <p className="p-5 font-mono text-sm text-danger/90">{result.error}</p>
          ) : (
            <div className="min-h-0 flex-1 overflow-auto">
              <BodyViewer bodyBase64={textToBase64(result.body ?? "")} contentType={null} />
              {result.truncated && <p className="px-5 pb-3 text-xs text-faint">Response truncated to 100 KB.</p>}
              <details className="border-t border-line">
                <summary className="cursor-pointer px-5 py-2.5 text-xs text-muted hover:text-fg">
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
