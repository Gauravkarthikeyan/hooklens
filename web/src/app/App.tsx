import { Toast } from "@base-ui/react/toast";
import { Menu } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AuthError, api } from "../lib/api";
import { navigate, useRoute } from "../lib/router";
import type { Inbox } from "../lib/types";
import { IconButton } from "../ui/Button";
import { Toasts, notify, toastManager } from "../ui/toast";
import { InboxView } from "./InboxView";
import { Logo, Sidebar } from "./Sidebar";
import { TokenGate } from "./TokenGate";
import { Welcome } from "./Welcome";

export function App() {
  const route = useRoute();
  const [inboxes, setInboxes] = useState<Inbox[] | null>(null);
  const [auth, setAuth] = useState<"ok" | "needed" | "wrong">("ok");
  const [creating, setCreating] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setInboxes(await api.inboxes());
      setAuth("ok");
    } catch (err) {
      if (err instanceof AuthError) setAuth((a) => (a === "ok" ? "needed" : "wrong"));
      else notify("Couldn't load inboxes", err instanceof Error ? err.message : String(err), "error");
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

  if (auth !== "ok") return <TokenGate wrong={auth === "wrong"} onDone={() => void load()} />;

  const sidebar = <Sidebar inboxes={inboxes} activeId={route.inboxId} onCreate={create} creating={creating} />;

  return (
    <Toast.Provider toastManager={toastManager}>
      <div className="flex h-dvh flex-col md:flex-row">
        <div className="hidden md:block">{sidebar}</div>

        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-surface px-2 md:hidden">
          <IconButton label="Open inboxes" onClick={() => setMenuOpen(true)}>
            <Menu className="size-5" aria-hidden />
          </IconButton>
          <Logo />
        </div>
        {menuOpen && (
          <div className="fixed inset-0 z-40 md:hidden">
            <button type="button" aria-label="Close inboxes" className="absolute inset-0 bg-black/50" onClick={() => setMenuOpen(false)} />
            <div className="relative h-full w-64">{sidebar}</div>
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
            <p className="m-auto p-8 text-sm text-muted">That inbox doesn't exist (any more).</p>
          ) : (
            <Welcome hasInboxes={(inboxes?.length ?? 0) > 0} onCreate={create} creating={creating} />
          )}
        </main>
      </div>
      <Toasts />
    </Toast.Provider>
  );
}
