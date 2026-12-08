import { Check, Copy, Monitor, Moon, Sun } from "lucide-react";
import { useState, type ComponentProps, type CSSProperties, type ReactElement, type ReactNode } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { setChoice, useTheme, type ThemeChoice } from "@/lib/theme";
import { cn } from "@/lib/utils";

const METHOD_STYLE: Record<string, string> = {
  GET: "bg-m-get/12 text-m-get ring-m-get/25",
  POST: "bg-m-post/12 text-m-post ring-m-post/25",
  PUT: "bg-m-put/12 text-m-put ring-m-put/25",
  PATCH: "bg-m-patch/12 text-m-patch ring-m-patch/25",
  DELETE: "bg-m-delete/12 text-m-delete ring-m-delete/25",
};

/** HTTP method as a filled pill; colour encodes the method, the text says it too. */
export function MethodPill({ method, className }: { method: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-[3.25rem] shrink-0 items-center justify-center rounded-md px-1.5 font-mono text-[10.5px] font-medium tracking-wide ring-1 ring-inset",
        METHOD_STYLE[method] ?? "bg-m-other/12 text-m-other ring-m-other/25",
        className,
      )}
    >
      {method}
    </span>
  );
}

async function writeClipboard(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Clipboard API blocked (plain http, iframes): a hidden textarea still works.
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.append(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
}

/** Copies `text`; the icon turns into a check for a moment and a toast confirms it. */
export function CopyButton({ text, label = "Copy", showLabel = false, className }: { text: string; label?: string; showLabel?: boolean; className?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await writeClipboard(text);
    setCopied(true);
    toast.success(`${label.replace(/^Copy\s*/i, "") || "Text"} copied`);
    setTimeout(() => setCopied(false), 1400);
  };
  const icon = copied ? <Check className="text-success" /> : <Copy />;
  if (showLabel) {
    return (
      <Button variant="ghost" size="sm" onClick={copy} className={cn("text-muted-foreground", className)}>
        {icon}
        {copied ? "Copied" : label}
      </Button>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" onClick={copy} aria-label={label} className={cn("size-7 text-muted-foreground", className)}>
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{copied ? "Copied" : label}</TooltipContent>
    </Tooltip>
  );
}

/** Every destructive action goes through this. */
export function Confirm({
  trigger,
  title,
  description,
  action,
  onConfirm,
}: {
  trigger: ReactElement;
  title: string;
  description: ReactNode;
  action: string;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="text-balance">{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-pretty">{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} className="bg-destructive text-white hover:bg-destructive/90">
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Icon button with a tooltip; `label` is required because screen readers need it. */
export function IconAction({ label, children, className, ...rest }: ComponentProps<typeof Button> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} {...rest} className={cn("size-8 text-muted-foreground", className)}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

const THEME_ICON: Record<ThemeChoice, typeof Sun> = { light: Sun, dark: Moon, system: Monitor };

export function ThemeMenu() {
  const { choice } = useTheme();
  const Icon = THEME_ICON[choice];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Theme" className="size-8 text-muted-foreground">
          <Icon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={choice} onValueChange={(v) => setChoice(v as ThemeChoice)}>
          <DropdownMenuRadioItem value="light">Light</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">Dark</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">System</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const GLYPH_HUES = ["#ffb224", "#6cb4ff", "#4ade94", "#c4a1ff", "#3dd6c4", "#ff7a7f", "#f9a8d4", "#a3e635"];

/** A small mark per inbox, coloured from its id, so inboxes are easy to tell apart. */
export function InboxGlyph({ id, name, className }: { id: string; name: string; className?: string }) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = GLYPH_HUES[h % GLYPH_HUES.length]!;
  const letter = (name.trim()[0] ?? "?").toUpperCase();
  return (
    <span
      aria-hidden
      className={cn(
        "inline-grid size-6 shrink-0 place-items-center rounded-md font-display text-[12px] font-semibold",
        // The hues are tuned for dark; on paper they're mixed toward ink to stay readable.
        "bg-[color-mix(in_srgb,var(--glyph)_16%,transparent)] text-[color-mix(in_srgb,var(--glyph)_55%,var(--foreground))] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--glyph)_35%,transparent)]",
        "dark:text-(--glyph)",
        className,
      )}
      style={{ "--glyph": hue } as CSSProperties}
    >
      {letter}
    </span>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <svg viewBox="0 0 32 32" className="size-6" aria-hidden>
        <rect width="32" height="32" rx="8" className="fill-foreground" />
        <circle cx="14" cy="14" r="6.5" fill="none" className="stroke-background" strokeWidth="2.6" />
        <circle cx="14" cy="14" r="2.2" className="fill-signal" />
        <path d="M19 19l5.5 5.5" className="stroke-signal" strokeWidth="2.8" strokeLinecap="round" />
      </svg>
      <span className="font-display text-[17px] font-semibold tracking-tight">hooklens</span>
    </span>
  );
}
