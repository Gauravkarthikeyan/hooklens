import { Search, ShieldAlert, ShieldCheck } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { MethodPill } from "@/components/bits";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Skeleton } from "@/components/ui/skeleton";
import { bytes, dayLabel, relativeTime } from "@/lib/format";
import { api } from "@/lib/api";
import type { RequestSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

export function RequestList({
  inboxId,
  requests,
  selectedId,
  onSelect,
  isFresh,
}: {
  inboxId: string;
  requests: RequestSummary[] | null;
  selectedId?: string;
  onSelect: (id: string) => void;
  isFresh: (id: string) => boolean;
}) {
  const [filter, setFilter] = useState("");
  const [, tick] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Keep "12s ago" honest.
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 10_000);
    return () => clearInterval(t);
  }, []);

  // Typing searches on the server, so text inside bodies and headers matches
  // too; the event label is matched here since the server doesn't store it.
  const [found, setFound] = useState<RequestSummary[] | null>(null);
  const q = filter.trim();
  useEffect(() => {
    if (!q) return setFound(null);
    let live = true;
    const t = setTimeout(() => {
      void api.requests(inboxId, undefined, q).then((list) => live && setFound(list));
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [inboxId, q, requests]);
  const shown = useMemo(() => {
    if (!requests || !q) return requests;
    const byHint = requests.filter((r) => r.hint?.toLowerCase().includes(q.toLowerCase()));
    const ids = new Set((found ?? []).map((r) => r.id));
    return [...(found ?? []), ...byHint.filter((r) => !ids.has(r.id))].sort((a, b) => b.receivedAt - a.receivedAt);
  }, [requests, q, found]);

  // j/k and the arrow keys move through the list like a mail client; "/" filters.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, [role=dialog]") || e.metaKey || e.ctrlKey) return;
      if (e.key === "/") {
        e.preventDefault();
        inputRef.current?.focus();
        return;
      }
      if (!shown?.length) return;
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
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" aria-hidden />
          <Input
            ref={inputRef}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && (setFilter(""), e.currentTarget.blur())}
            placeholder="Search events, paths, headers, bodies"
            aria-label="Filter requests"
            className="h-8 pl-8 pr-8"
          />
          {!filter && <Kbd className="absolute right-2 top-1/2 -translate-y-1/2">/</Kbd>}
        </div>
      </div>

      {shown === null ? (
        <div className="space-y-3 p-4" aria-label="Loading requests">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <p className="p-6 text-center text-sm text-muted-foreground">No requests match “{filter}”.</p>
      ) : (
        <ul ref={listRef} className="min-h-0 flex-1 overflow-y-auto" aria-label="Requests">
          {shown.map((r, i) => {
            const day = dayLabel(r.receivedAt);
            const selected = r.id === selectedId;
            return (
              <Fragment key={r.id}>
                {(i === 0 || dayLabel(shown[i - 1]!.receivedAt) !== day) && (
                  <li aria-hidden className="sticky top-0 z-10 border-b bg-background/90 px-4 py-1 text-[11px] font-medium text-faint backdrop-blur">
                    {day}
                  </li>
                )}
                <li data-id={r.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(r.id)}
                    aria-current={selected ? "true" : undefined}
                    className={cn(
                      "relative flex w-full items-center gap-3 border-b border-border/60 px-4 py-2.5 text-left transition-colors duration-150",
                      selected ? "bg-accent" : "hover:bg-accent/50",
                      isFresh(r.id) && "animate-[arrive_1.2s_ease-out]",
                    )}
                  >
                    {selected && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r bg-primary" aria-hidden />}
                    <MethodPill method={r.method} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-[13px]">
                        {r.path}
                        {r.query && <span className="text-faint">?{r.query}</span>}
                      </span>
                      <span className="mt-0.5 flex min-w-0 gap-2 text-xs text-faint tabular-nums">
                        {r.hint && (
                          <>
                            <span className="truncate font-mono text-primary/90">{r.hint}</span>
                            <span aria-hidden>·</span>
                          </>
                        )}
                        <span className="shrink-0">{relativeTime(r.receivedAt)}</span>
                        <span aria-hidden>·</span>
                        <span className="shrink-0">{bytes(r.bodySize)}</span>
                      </span>
                    </span>
                    {r.signature &&
                      (r.signature.valid ? (
                        <ShieldCheck className="size-4 shrink-0 text-success" aria-label="Signature valid" />
                      ) : (
                        <ShieldAlert className="size-4 shrink-0 text-destructive" aria-label="Signature invalid" />
                      ))}
                  </button>
                </li>
              </Fragment>
            );
          })}
        </ul>
      )}
      <p className="hidden border-t px-4 py-2 text-xs text-faint lg:flex lg:items-center lg:gap-1.5">
        <Kbd>j</Kbd>
        <Kbd>k</Kbd> move
        <span className="mx-1" aria-hidden>
          ·
        </span>
        <Kbd>?</Kbd> all shortcuts
      </p>
    </div>
  );
}
