import { Plus } from "lucide-react";
import { InboxGlyph, Logo, ThemeMenu } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Skeleton } from "@/components/ui/skeleton";
import { relativeTime } from "@/lib/format";
import { navigate } from "@/lib/router";
import type { Inbox } from "@/lib/types";
import { cn } from "@/lib/utils";

export function Sidebar({
  inboxes,
  activeId,
  onCreate,
  creating,
  onPalette,
}: {
  inboxes: Inbox[] | null;
  activeId?: string;
  onCreate: () => void;
  creating: boolean;
  onPalette: () => void;
}) {
  return (
    <nav aria-label="Inboxes" className="flex h-full w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar">
      <div className="flex h-14 items-center justify-between pl-4 pr-2">
        <button type="button" onClick={() => navigate({})} className="rounded-md" aria-label="hooklens home">
          <Logo />
        </button>
        <ThemeMenu />
      </div>

      <div className="space-y-2 px-3">
        <Button className="w-full" onClick={onCreate} disabled={creating}>
          <Plus />
          New inbox
        </Button>
        <button
          type="button"
          onClick={onPalette}
          className="flex h-8 w-full items-center gap-2 rounded-md border border-input bg-background/60 px-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          Jump to…
          <span className="ml-auto flex gap-0.5">
            <Kbd>⌘</Kbd>
            <Kbd>K</Kbd>
          </span>
        </button>
      </div>

      <div className="mt-6 flex items-baseline justify-between px-4">
        <p className="text-xs font-medium text-faint">Inboxes</p>
        {inboxes && <p className="font-mono text-[11px] text-faint tabular-nums">{inboxes.length}</p>}
      </div>
      <ul className="mt-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-4">
        {inboxes === null
          ? Array.from({ length: 4 }, (_, i) => (
              <li key={i} className="px-2 py-1.5">
                <Skeleton className="h-8" />
              </li>
            ))
          : inboxes.map((i) => {
              const active = i.id === activeId;
              return (
                <li key={i.id}>
                  <button
                    type="button"
                    onClick={() => navigate({ inboxId: i.id })}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors duration-150",
                      active ? "bg-sidebar-accent text-foreground" : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
                    )}
                  >
                    <InboxGlyph id={i.id} name={i.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{i.name}</span>
                      <span className="block text-xs text-faint tabular-nums">
                        {i.lastRequestAt ? relativeTime(i.lastRequestAt) : "no requests yet"}
                      </span>
                    </span>
                    <span className="font-mono text-[11px] text-faint tabular-nums">{i.requestCount}</span>
                  </button>
                </li>
              );
            })}
      </ul>
      <p className="border-t border-sidebar-border px-4 py-3 text-xs text-faint">Self-hosted · your data stays here</p>
    </nav>
  );
}
