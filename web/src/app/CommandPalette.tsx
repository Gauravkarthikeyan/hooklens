import { Keyboard, Monitor, Moon, Plus, Sun } from "lucide-react";
import { useEffect } from "react";
import { InboxGlyph } from "@/components/bits";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, CommandShortcut } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { relativeTime } from "@/lib/format";
import { navigate } from "@/lib/router";
import { setChoice } from "@/lib/theme";
import type { Inbox } from "@/lib/types";

const isTyping = (e: KeyboardEvent) => (e.target as HTMLElement).closest("input, textarea, [contenteditable=true]") !== null;

/** ⌘K / Ctrl+K opens the palette, "?" the shortcuts sheet. */
export function useGlobalKeys(openPalette: () => void, openHelp: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        openPalette();
      } else if (e.key === "?" && !isTyping(e)) {
        openHelp();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openPalette, openHelp]);
}

export function CommandPalette({
  open,
  onOpenChange,
  inboxes,
  onCreate,
  onHelp,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  inboxes: Inbox[] | null;
  onCreate: () => void;
  onHelp: () => void;
}) {
  const run = (fn: () => void) => () => {
    onOpenChange(false);
    fn();
  };
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Jump to" description="Search inboxes and actions">
      <CommandInput placeholder="Search inboxes and actions…" />
      <CommandList>
        <CommandEmpty>Nothing matches.</CommandEmpty>
        {inboxes && inboxes.length > 0 && (
          <CommandGroup heading="Inboxes">
            {inboxes.map((i) => (
              <CommandItem key={i.id} value={`${i.name} ${i.id}`} onSelect={run(() => navigate({ inboxId: i.id }))}>
                <InboxGlyph id={i.id} name={i.name} className="size-5 text-[10px]" />
                <span className="truncate">{i.name}</span>
                <span className="ml-auto text-xs text-faint tabular-nums">
                  {i.requestCount} · {i.lastRequestAt ? relativeTime(i.lastRequestAt) : "empty"}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        <CommandSeparator />
        <CommandGroup heading="Actions">
          <CommandItem onSelect={run(onCreate)}>
            <Plus />
            New inbox
          </CommandItem>
          <CommandItem onSelect={run(onHelp)}>
            <Keyboard />
            Keyboard shortcuts
            <CommandShortcut>?</CommandShortcut>
          </CommandItem>
        </CommandGroup>
        <CommandGroup heading="Theme">
          <CommandItem onSelect={run(() => setChoice("light"))}>
            <Sun />
            Light
          </CommandItem>
          <CommandItem onSelect={run(() => setChoice("dark"))}>
            <Moon />
            Dark
          </CommandItem>
          <CommandItem onSelect={run(() => setChoice("system"))}>
            <Monitor />
            Match the system
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

const SHORTCUTS: [string[], string][] = [
  [["⌘", "K"], "Jump to an inbox or action"],
  [["j"], "Next request"],
  [["k"], "Previous request"],
  [["/"], "Filter requests"],
  [["?"], "This list"],
];

export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-display">Keyboard shortcuts</DialogTitle>
          <DialogDescription>hooklens is built to be driven from the keyboard.</DialogDescription>
        </DialogHeader>
        <dl className="divide-y divide-border">
          {SHORTCUTS.map(([keys, what]) => (
            <div key={what} className="flex items-center justify-between py-2 text-sm">
              <dt className="text-muted-foreground">{what}</dt>
              <dd className="flex gap-1">
                {keys.map((k) => (
                  <Kbd key={k}>{k}</Kbd>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
