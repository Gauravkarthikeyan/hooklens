import { Dialog } from "@base-ui/react/dialog";
import { useState, type FormEvent, type ReactElement } from "react";
import { api } from "../lib/api";
import type { Inbox, ResponseSettings } from "../lib/types";
import { Button } from "../ui/Button";
import { notify } from "../ui/toast";

const PRESETS: { label: string; value: ResponseSettings }[] = [
  { label: "200 OK", value: { status: 200, contentType: "application/json", body: "", delayMs: 0 } },
  { label: "204 No Content", value: { status: 204, contentType: "text/plain", body: "", delayMs: 0 } },
  { label: "500 error", value: { status: 500, contentType: "application/json", body: '{"error":"internal"}', delayMs: 0 } },
  { label: "Slow (8 s)", value: { status: 200, contentType: "application/json", body: "", delayMs: 8000 } },
];

const field = "h-9 w-full rounded-md border border-line bg-bg px-3 text-sm outline-none transition-colors focus:border-accent";

export function ResponseSettingsDialog({ inbox, trigger, onSaved }: { inbox: Inbox; trigger: ReactElement; onSaved: (i: Inbox) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ResponseSettings>(inbox.response);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof ResponseSettings>(k: K, v: ResponseSettings[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    try {
      onSaved(await api.setResponse(inbox.id, draft));
      notify("Response saved", `Senders now get ${draft.status}${draft.delayMs ? ` after ${draft.delayMs / 1000} s` : ""}.`);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setDraft(inbox.response);
          setError(null);
        }
      }}
    >
      <Dialog.Trigger render={trigger} />
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/50 transition-opacity duration-150 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Popup className="fixed left-1/2 top-1/2 z-50 w-[min(94vw,32rem)] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-line bg-surface shadow-xl transition-[opacity,transform] duration-150 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
          <form onSubmit={save}>
            <div className="border-b border-line p-6 pb-4">
              <Dialog.Title className="text-base font-semibold">What this inbox answers</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted text-pretty">
                Test how your sender handles errors, empty replies and slow endpoints.
              </Dialog.Description>
              <div className="mt-4 flex flex-wrap gap-2">
                {PRESETS.map((p) => (
                  <Button key={p.label} size="sm" onClick={() => setDraft(p.value)}>
                    {p.label}
                  </Button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 p-6">
              <label className="text-xs font-medium text-muted">
                Status code
                <input type="number" min={200} max={599} className={`${field} mt-1.5 font-mono tabular-nums`} value={draft.status} onChange={(e) => set("status", Number(e.target.value))} />
              </label>
              <label className="text-xs font-medium text-muted">
                Content type
                <input className={`${field} mt-1.5 font-mono`} value={draft.contentType} onChange={(e) => set("contentType", e.target.value)} spellCheck={false} />
              </label>
              <label className="col-span-2 text-xs font-medium text-muted">
                Body <span className="font-normal text-faint">(empty = a small JSON acknowledgement)</span>
                <textarea rows={4} className={`${field} mt-1.5 h-auto py-2 font-mono`} value={draft.body} onChange={(e) => set("body", e.target.value)} spellCheck={false} />
              </label>
              <label className="col-span-2 text-xs font-medium text-muted">
                <span className="flex justify-between">
                  Delay before answering <span className="font-mono tabular-nums text-fg">{(draft.delayMs / 1000).toFixed(1)} s</span>
                </span>
                <input type="range" min={0} max={30000} step={500} className="mt-2 w-full accent-[var(--color-accent)]" value={draft.delayMs} onChange={(e) => set("delayMs", Number(e.target.value))} />
              </label>
              {error && (
                <p role="alert" className="col-span-2 text-sm text-danger">
                  {error}
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
              <Dialog.Close render={<Button variant="ghost">Cancel</Button>} />
              <Button variant="primary" type="submit">
                Save response
              </Button>
            </div>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
