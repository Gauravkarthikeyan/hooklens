import { METHOD_COLOR } from "../lib/format";
import { cn } from "../lib/cn";

export function MethodBadge({ method, className }: { method: string; className?: string }) {
  return (
    <span className={cn("inline-block w-14 shrink-0 font-mono text-[11px] font-medium", METHOD_COLOR[method] ?? "text-other", className)}>
      {method}
    </span>
  );
}
