import { ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

/** Objects deeper than this start collapsed, so a huge payload opens readable. */
const OPEN_DEPTH = 2;

export function JsonTree({ value }: { value: unknown }) {
  return (
    <div role="tree" aria-label="JSON body" className="p-5 font-mono text-[13px] leading-6">
      <Node value={value as Json} depth={0} last />
    </div>
  );
}

function Scalar({ value }: { value: Json }) {
  if (value === null || typeof value === "boolean") return <span className="text-m-patch">{String(value)}</span>;
  if (typeof value === "number") return <span className="text-m-put">{value}</span>;
  return <span className="break-all text-m-post">{JSON.stringify(value)}</span>;
}

function Node({ name, value, depth, last }: { name?: string; value: Json; depth: number; last: boolean }) {
  const isArr = Array.isArray(value);
  const isObj = value !== null && typeof value === "object";
  const [open, setOpen] = useState(depth < OPEN_DEPTH);
  const comma = last ? null : <span className="text-faint">,</span>;
  const label: ReactNode =
    name === undefined ? null : (
      <>
        <span className="text-m-get">{JSON.stringify(name)}</span>
        <span className="text-faint">: </span>
      </>
    );

  if (!isObj) {
    return (
      <div role="treeitem" aria-selected={false} className="pl-5">
        {label}
        <Scalar value={value} />
        {comma}
      </div>
    );
  }

  const entries: [string | undefined, Json][] = isArr ? value.map((v) => [undefined, v]) : Object.entries(value);
  const [lb, rb] = isArr ? ["[", "]"] : ["{", "}"];
  if (entries.length === 0) {
    return (
      <div className="pl-5">
        {label}
        <span className="text-faint">
          {lb}
          {rb}
        </span>
        {comma}
      </div>
    );
  }

  return (
    <div role="treeitem" aria-expanded={open} aria-selected={false}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="group flex w-full items-start rounded-sm text-left hover:bg-accent/60"
      >
        <ChevronRight className={cn("mt-1 size-4 shrink-0 text-faint transition-transform duration-150", open && "rotate-90")} aria-hidden />
        <span className="pl-1">
          {label}
          <span className="text-faint">{lb}</span>
          {!open && (
            <>
              <span className="mx-1 rounded bg-muted px-1.5 text-xs text-muted-foreground">
                {entries.length} {isArr ? (entries.length === 1 ? "item" : "items") : entries.length === 1 ? "key" : "keys"}
              </span>
              <span className="text-faint">{rb}</span>
              {comma}
            </>
          )}
        </span>
      </button>
      {open && (
        <>
          <div role="group" className="ml-[7px] border-l border-border/70 pl-2">
            {entries.map(([k, v], i) => (
              <Node key={k ?? i} name={k} value={v} depth={depth + 1} last={i === entries.length - 1} />
            ))}
          </div>
          <div className="pl-5">
            <span className="text-faint">{rb}</span>
            {comma}
          </div>
        </>
      )}
    </div>
  );
}
