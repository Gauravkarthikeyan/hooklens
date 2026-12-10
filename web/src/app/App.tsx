import { Menu } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Logo, ThemeMenu } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthError, api } from "@/lib/api";
import { navigate, useRoute } from "@/lib/router";
import type { Inbox } from "@/lib/types";
import { InboxView } from "./InboxView";
import { Sidebar } from "./Sidebar";
import { TokenGate } from "./TokenGate";
import { useGlobalKeys } from "./useGlobalKeys";
import { Welcome } from "./Welcome";

// The palette (cmdk) and the shortcuts sheet load the first time they're opened.
const CommandPalette = lazy(() => import("./CommandPalette").then((m) => ({ default: m.CommandPalette })));
const ShortcutsDialog = lazy(() => import("./CommandPalette").then((m) => ({ default: m.ShortcutsDialog })));

export function App() {
  const route = useRoute();
  const [inboxes, setInboxes] = useState<Inbox[] | null>(null);
  const [auth, setAuth] = useState<"ok" | "needed" | "wrong">("ok");
  const [creating, setCreating] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);
  // Stay mounted after the first open, so the close animation still plays.
  const [paletteUsed, setPaletteUsed] = useState(false);
  const [helpUsed, setHelpUsed] = useState(false);
  if (palette && !paletteUsed) setPaletteUsed(true);
  if (help && !helpUsed) setHelpUsed(true);
  useGlobalKeys(
    useCallback(() => setPalette((o) => !o), []),
    useCallback(() => setHelp(true), []),
  );

  const load = useCallback(async () => {
    try {
      setInboxes(await api.inboxes());
      setAuth("ok");
    } catch (err) {
      if (err instanceof AuthError) setAuth((a) => (a === "ok" ? "needed" : "wrong"));
      else toast.error("Couldn't load inboxes", { description: err instanceof Error ? err.message : String(err) });
    }
  }, []);

  // Counts and "last request" times drift as requests arrive; refresh quietly.
  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 8000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => setMenuOpen(false), [route.inboxId]);

  const create = async () => {
    setCreating(true);
    try {
      const inbox = await api.createInbox(`Inbox ${(inboxes?.length ?? 0) + 1}`);
      setInboxes((list) => [inbox, ...(list ?? [])]);
      navigate({ inboxId: inbox.id });
    } finally {
      setCreating(false);
    }
  };

  const replace = (i: Inbox) => setInboxes((list) => list?.map((x) => (x.id === i.id ? i : x)) ?? null);
  const active = inboxes?.find((i) => i.id === route.inboxId);

  if (auth !== "ok") {
    return (
      <TooltipProvider>
        <TokenGate wrong={auth === "wrong"} onDone={() => void load()} />
      </TooltipProvider>
    );
  }

  const sidebar = <Sidebar inboxes={inboxes} activeId={route.inboxId} onCreate={create} creating={creating} onPalette={() => setPalette(true)} />;

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-dvh flex-col md:flex-row">
        <div className="hidden md:block">{sidebar}</div>

        <div className="flex h-12 shrink-0 items-center gap-2 border-b bg-sidebar px-2 md:hidden">
          <Button variant="ghost" size="icon" aria-label="Open inboxes" onClick={() => setMenuOpen(true)}>
            <Menu />
          </Button>
          <Logo />
          <div className="ml-auto">
            <ThemeMenu />
          </div>
        </div>
        {menuOpen && (
          <div className="fixed inset-0 z-40 md:hidden">
            <button type="button" aria-label="Close inboxes" className="absolute inset-0 bg-black/50 animate-in fade-in" onClick={() => setMenuOpen(false)} />
            <div className="relative h-full w-64 animate-in slide-in-from-left duration-200">{sidebar}</div>
          </div>
        )}

        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          {active ? (
            <InboxView
              key={active.id}
              inbox={active}
              requestId={route.requestId}
              onChanged={replace}
              onActivity={() => void load()}
              onDeleted={(id) => {
                setInboxes((list) => list?.filter((i) => i.id !== id) ?? null);
                navigate({});
              }}
            />
          ) : inboxes && route.inboxId ? (
            <p className="m-auto p-8 text-sm text-muted-foreground">That inbox doesn't exist (any more).</p>
          ) : (
            <Welcome hasInboxes={(inboxes?.length ?? 0) > 0} onCreate={create} creating={creating} />
          )}
        </main>
      </div>
      <Suspense>
        {paletteUsed && (
          <CommandPalette open={palette} onOpenChange={setPalette} inboxes={inboxes} onCreate={create} onHelp={() => setHelp(true)} />
        )}
        {helpUsed && <ShortcutsDialog open={help} onOpenChange={setHelp} />}
      </Suspense>
      <Toaster position="bottom-right" />
    </TooltipProvider>
  );
}
