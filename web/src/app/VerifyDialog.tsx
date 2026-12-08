import { useState, type FormEvent, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { api } from "@/lib/api";
import type { Inbox, Provider } from "@/lib/types";

export const PROVIDER_NAME: Record<Provider, string> = { stripe: "Stripe", github: "GitHub", slack: "Slack" };

const WHERE: Record<Provider, { header: string; secret: string; placeholder: string }> = {
  stripe: { header: "Stripe-Signature", secret: "the endpoint's signing secret (Developers → Webhooks → your endpoint)", placeholder: "whsec_…" },
  github: { header: "X-Hub-Signature-256", secret: "the secret you typed when creating the webhook", placeholder: "webhook secret" },
  slack: { header: "X-Slack-Signature", secret: "the app's Signing Secret (Basic Information → App Credentials)", placeholder: "signing secret" },
};

/** Which sender a request came from, judged by its signature header. */
export function detectProvider(headers: [string, string][] | undefined): Provider | undefined {
  const names = new Set(headers?.map(([k]) => k.toLowerCase()));
  if (names.has("stripe-signature")) return "stripe";
  if (names.has("x-hub-signature-256")) return "github";
  if (names.has("x-slack-signature")) return "slack";
  return undefined;
}

export function VerifyDialog({
  inbox,
  trigger,
  onSaved,
  detected,
}: {
  inbox: Inbox;
  trigger: ReactElement;
  onSaved: (i: Inbox) => void;
  /** Sender guessed from the newest request, used when nothing is set yet. */
  detected?: Provider;
}) {
  const initial = inbox.verify?.provider ?? detected ?? "stripe";
  const [open, setOpen] = useState(false);
  const [provider, setProvider] = useState<Provider>(initial);
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async (body: Parameters<typeof api.setVerify>[1], message: string) => {
    setBusy(true);
    try {
      onSaved(await api.setVerify(inbox.id, body));
      toast.success(message);
      setOpen(false);
    } catch (err) {
      toast.error("Couldn't save", { description: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save({ provider, secret }, `Checking ${PROVIDER_NAME[provider]} signatures`);
  };
  const where = WHERE[provider];

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setProvider(initial);
          setSecret("");
        }
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle className="font-display text-lg">Check signatures</DialogTitle>
            <DialogDescription className="text-pretty">
              hooklens recomputes each request's signature with your secret, so you know whether the payload your handler rejects was really signed. Existing requests are re-checked too.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label className="text-xs text-muted-foreground">Sender</Label>
            <ToggleGroup type="single" variant="outline" value={provider} onValueChange={(v) => v && setProvider(v as Provider)} className="w-full">
              {(Object.keys(PROVIDER_NAME) as Provider[]).map((p) => (
                <ToggleGroupItem key={p} value={p} className="flex-1">
                  {PROVIDER_NAME[p]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <p className="text-xs text-faint">
              Reads the <span className="font-mono text-muted-foreground">{where.header}</span> header.
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="verify-secret" className="text-xs text-muted-foreground">
              Secret
            </Label>
            <Input
              id="verify-secret"
              type="password"
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
              placeholder={inbox.verify?.provider === provider ? `${inbox.verify.secretHint} is set; paste a new one to replace it` : where.placeholder}
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
            />
            <p className="text-xs text-faint text-pretty">Use {where.secret}. It's stored in this hooklens's database and never sent back to the browser.</p>
          </div>
          <DialogFooter className="sm:justify-between">
            {inbox.verify ? (
              <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" disabled={busy} onClick={() => void save({ provider: null }, "Signature checks off")}>
                Turn off
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" disabled={busy || !secret.trim()}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
