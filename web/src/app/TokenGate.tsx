import { KeyRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { setToken } from "../lib/api";
import { Button } from "../ui/Button";
import { Logo } from "./Sidebar";

export function TokenGate({ onDone, wrong }: { onDone: () => void; wrong: boolean }) {
  const [value, setValue] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setToken(value.trim());
    onDone();
  };
  return (
    <main className="grid h-dvh place-items-center p-6">
      <form onSubmit={submit} className="w-full max-w-sm rounded-xl border border-line bg-surface p-6">
        <Logo />
        <h1 className="mt-6 text-lg font-semibold">This hooklens is private</h1>
        <p className="mt-1 text-sm text-muted text-pretty">Enter the access token it was started with (HOOKLENS_TOKEN).</p>
        <label className="mt-5 block text-xs font-medium text-muted" htmlFor="token">
          Access token
        </label>
        <div className="relative mt-1.5">
          <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
          <input
            id="token"
            type="password"
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="h-9 w-full rounded-md border border-line bg-bg pl-9 pr-3 font-mono text-sm outline-none focus:border-accent"
          />
        </div>
        {wrong && (
          <p role="alert" className="mt-2 text-sm text-danger">
            That token didn't work.
          </p>
        )}
        <Button variant="primary" type="submit" className="mt-5 w-full" disabled={!value.trim()}>
          Unlock
        </Button>
      </form>
    </main>
  );
}
