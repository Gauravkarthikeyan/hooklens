import { Plus } from "lucide-react";
import { cn } from "../lib/cn";
import { relativeTime } from "../lib/format";
import { navigate } from "../lib/router";
import type { Inbox } from "../lib/types";
import { Button } from "../ui/Button";
import { Skeleton } from "../ui/Skeleton";

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 font-semibold">
      <svg viewBox="0 0 32 32" className="size-6" aria-hidden>
        <rect width="32" height="32" rx="8" className="fill-raised" />
        <circle cx="14" cy="14" r="7" fill="none" stroke="var(--color-accent)" strokeWidth="3" />
        <path d="M19 19l6 6" stroke="var(--color-accent)" strokeWidth="3" strokeLinecap="round" />
      </svg>
      hooklens
    </span>
  );
}

export function Sidebar({
  inboxes,
  activeId,
  onCreate,
  creating,
}: {
  inboxes: Inbox[] | null;
  activeId?: string;
  onCreate: () => void;
  creating: boolean;
}) {
  return (
    <nav aria-label="Inboxes" className="flex h-full w-64 shrink-0 flex-col border-r border-line bg-surface">
      <div className="flex h-14 items-center px-4">
        <button type="button" onClick={() => navigate({})} className="rounded" aria-label="hooklens home">
          <Logo />
        </button>
      </div>
      <div className="px-3">
        <Button variant="primary" className="w-full" onClick={onCreate} disabled={creating}>
          <Plus className="size-4" aria-hidden />
          New inbox
        </Button>
      </div>
      <p className="mt-6 px-4 text-xs font-medium text-faint">Inboxes</p>
      <ul className="mt-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-4">
        {inboxes === null
          ? Array.from({ length: 4 }, (_, i) => (
              <li key={i} className="px-2 py-1.5">
                <Skeleton className="h-8" />
              </li>
            ))
          : inboxes.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  onClick={() => navigate({ inboxId: i.id })}
                  aria-current={i.id === activeId ? "page" : undefined}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left transition-colors duration-150",
                    i.id === activeId ? "bg-raised text-fg" : "text-muted hover:bg-raised/60 hover:text-fg",
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{i.name}</span>
                    <span className="block text-xs text-faint tabular-nums">
                      {i.lastRequestAt ? relativeTime(i.lastRequestAt) : "no requests yet"}
                    </span>
                  </span>
                  <span className="rounded bg-bg px-1.5 py-0.5 font-mono text-[11px] text-muted tabular-nums">{i.requestCount}</span>
                </button>
              </li>
            ))}
      </ul>
      <p className="border-t border-line px-4 py-3 text-xs text-faint">Self-hosted · your data stays here</p>
    </nav>
  );
}
