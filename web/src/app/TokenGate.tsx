import { KeyRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Logo } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { setToken } from "@/lib/api";

export function TokenGate({ onDone, wrong }: { onDone: () => void; wrong: boolean }) {
  const [value, setValue] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setToken(value.trim());
    onDone();
  };
  return (
    <main className="grid h-dvh place-items-center p-6">
      <form onSubmit={submit} className="w-full max-w-sm rounded-xl border bg-card p-6 shadow-sm">
        <Logo />
        <h1 className="mt-6 font-display text-xl font-semibold tracking-tight">This hooklens is private</h1>
        <p className="mt-1 text-sm text-muted-foreground text-pretty">Enter the access token it was started with (HOOKLENS_TOKEN).</p>
        <Label className="mt-5 text-xs text-muted-foreground" htmlFor="token">
          Access token
        </Label>
        <div className="relative mt-1.5">
          <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
          <Input
            id="token"
            type="password"
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="pl-9 font-mono"
          />
        </div>
        {wrong && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            That token didn't work.
          </p>
        )}
        <Button type="submit" className="mt-5 w-full" disabled={!value.trim()}>
          Unlock
        </Button>
      </form>
    </main>
  );
}
