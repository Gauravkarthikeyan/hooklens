import { Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "../lib/cn";
import { bytes, relativeTime } from "../lib/format";
import type { RequestSummary } from "../lib/types";
import { Kbd } from "../ui/Kbd";
import { MethodBadge } from "../ui/MethodBadge";
import { Skeleton } from "../ui/Skeleton";

export function RequestList({
  requests,
  selectedId,
  onSelect,
  isFresh,
}: {
  requests: RequestSummary[] | null;
  selectedId?: string;
  onSelect: (id: string) => void;
  isFresh: (id: string) => boolean;
}) {
  const [filter, setFilter] = useState("");
  const [, tick] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  // Keep "12s ago" honest.
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 10_000);
    return () => clearInterval(t);
  }, []);

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!requests || !q) return requests;
    return requests.filter((r) => `${r.method} ${r.path}?${r.query} ${r.contentType ?? ""} ${r.hint ?? ""}`.toLowerCase().includes(q));
  }, [requests, filter]);

  // j/k and the arrow keys move through the list, like a mail client.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, [role=dialog]") || e.metaKey || e.ctrlKey || !shown?.length) return;
      const dir = e.key === "j" || e.key === "ArrowDown" ? 1 : e.key === "k" || e.key === "ArrowUp" ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      const i = shown.findIndex((r) => r.id === selectedId);
      const next = shown[Math.max(0, Math.min(shown.length - 1, i < 0 ? 0 : i + dir))]!;
      onSelect(next.id);
      listRef.current?.querySelector(`[data-id="${next.id}"]`)?.scrollIntoView({ block: "nearest" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown, selectedId, onSelect]);

  return (
    <div className="flex min-h-0 flex-col">
      <div className="border-b border-line p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" aria-hidden />
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by event, path, method"
            aria-label="Filter requests"
            className="h-8 w-full rounded-md border border-line bg-bg pl-8 pr-3 text-sm outline-none transition-colors placeholder:text-faint focus:border-accent"
          />
        </div>
      </div>

      {shown === null ? (
        <div className="space-y-3 p-4" aria-label="Loading requests">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-9" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <p className="p-6 text-center text-sm text-muted">No requests match “{filter}”.</p>
      ) : (
        <ul ref={listRef} className="min-h-0 flex-1 overflow-y-auto" aria-label="Requests">
          {shown.map((r) => (
            <li key={r.id} data-id={r.id}>
              <button
                type="button"
                onClick={() => onSelect(r.id)}
                aria-current={r.id === selectedId ? "true" : undefined}
                className={cn(
                  "relative flex w-full items-center gap-2 border-b border-line/60 px-4 py-2.5 text-left transition-colors duration-150",
                  r.id === selectedId ? "bg-raised" : "hover:bg-raised/60",
                  isFresh(r.id) && "animate-[arrive_1.2s_ease-out]",
                )}
              >
                {r.id === selectedId && <span className="absolute inset-y-0 left-0 w-0.5 bg-accent" aria-hidden />}
                <MethodBadge method={r.method} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-mono text-[13px]">
                    {r.path}
                    {r.query && <span className="text-faint">?{r.query}</span>}
                  </span>
                  <span className="mt-0.5 flex min-w-0 gap-2 text-xs text-faint tabular-nums">
                    {r.hint && (
                      <>
                        <span className="truncate font-mono text-muted">{r.hint}</span>
                        <span aria-hidden>·</span>
                      </>
                    )}
                    <span className="shrink-0">{relativeTime(r.receivedAt)}</span>
                    <span aria-hidden>·</span>
                    <span className="shrink-0">{bytes(r.bodySize)}</span>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="hidden border-t border-line px-4 py-2 text-xs text-faint lg:flex lg:items-center lg:gap-1.5">
        <Kbd>j</Kbd>
        <Kbd>k</Kbd> to move through requests
      </p>
    </div>
  );
}
