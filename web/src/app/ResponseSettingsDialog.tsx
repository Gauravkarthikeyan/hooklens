import { useState, type FormEvent, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import type { Inbox, ResponseSettings } from "@/lib/types";
import { cn } from "@/lib/utils";

const PRESETS: { label: string; value: ResponseSettings }[] = [
  { label: "200 OK", value: { status: 200, contentType: "application/json", body: "", delayMs: 0 } },
  { label: "204 No Content", value: { status: 204, contentType: "text/plain", body: "", delayMs: 0 } },
  { label: "500 error", value: { status: 500, contentType: "application/json", body: '{"error":"internal"}', delayMs: 0 } },
  { label: "Slow (8 s)", value: { status: 200, contentType: "application/json", body: "", delayMs: 8000 } },
];

const same = (a: ResponseSettings, b: ResponseSettings) =>
  a.status === b.status && a.contentType === b.contentType && a.body === b.body && a.delayMs === b.delayMs;

export function ResponseSettingsDialog({ inbox, trigger, onSaved }: { inbox: Inbox; trigger: ReactElement; onSaved: (i: Inbox) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ResponseSettings>(inbox.response);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof ResponseSettings>(k: K, v: ResponseSettings[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    try {
      onSaved(await api.setResponse(inbox.id, draft));
      toast.success("Response saved", { description: `Senders now get ${draft.status}${draft.delayMs ? ` after ${draft.delayMs / 1000} s` : ""}.` });
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setDraft(inbox.response);
          setError(null);
        }
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={save} className="grid gap-5">
          <DialogHeader>
            <DialogTitle className="font-display text-lg">What this inbox answers</DialogTitle>
            <DialogDescription className="text-pretty">Test how your sender handles errors, empty replies and slow endpoints.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Presets">
            {PRESETS.map((p) => (
              <Button
                key={p.label}
                type="button"
                size="sm"
                variant="outline"
                aria-pressed={same(draft, p.value)}
                className={cn(same(draft, p.value) && "border-primary text-primary")}
                onClick={() => setDraft(p.value)}
              >
                {p.label}
              </Button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="rs-status" className="text-xs text-muted-foreground">
                Status code
              </Label>
              <Input id="rs-status" type="number" min={200} max={599} className="font-mono tabular-nums" value={draft.status} onChange={(e) => set("status", Number(e.target.value))} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="rs-type" className="text-xs text-muted-foreground">
                Content type
              </Label>
              <Input id="rs-type" className="font-mono" value={draft.contentType} onChange={(e) => set("contentType", e.target.value)} spellCheck={false} />
            </div>
            <div className="col-span-2 grid gap-1.5">
              <Label htmlFor="rs-body" className="text-xs text-muted-foreground">
                Body <span className="font-normal text-faint">(empty = a small JSON acknowledgement)</span>
              </Label>
              <Textarea id="rs-body" rows={4} className="font-mono" value={draft.body} onChange={(e) => set("body", e.target.value)} spellCheck={false} />
            </div>
            <div className="col-span-2 grid gap-3">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-muted-foreground">Delay before answering</span>
                <span className="font-mono text-foreground tabular-nums">{(draft.delayMs / 1000).toFixed(1)} s</span>
              </div>
              <Slider aria-label="Delay before answering" min={0} max={30000} step={500} value={[draft.delayMs]} onValueChange={([v]) => set("delayMs", v ?? 0)} />
            </div>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit">Save response</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
