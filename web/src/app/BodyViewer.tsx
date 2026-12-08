import { useState } from "react";
import { CopyButton } from "@/components/bits";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { decodeBody, hexDump } from "@/lib/format";
import { highlightJson, type TokenKind } from "@/lib/highlight";
import { JsonTree } from "./JsonTree";

const TOKEN_CLASS: Record<TokenKind, string> = {
  key: "text-m-get",
  string: "text-m-post",
  number: "text-m-put",
  literal: "text-m-patch",
  punct: "text-faint",
  space: "",
};

type View = "tree" | "pretty" | "raw";

export function BodyViewer({ bodyBase64, contentType }: { bodyBase64: string; contentType: string | null }) {
  const body = decodeBody(bodyBase64, contentType);
  const [view, setView] = useState<View>("tree");

  if (body.kind === "empty") {
    return <p className="px-5 py-10 text-center text-sm text-muted-foreground">No body. This request carried headers only.</p>;
  }

  const views: View[] = body.kind === "json" ? ["tree", "pretty", "raw"] : body.kind === "form" ? ["pretty", "raw"] : ["raw"];
  const shown: View = views.includes(view) ? view : views[0]!;
  const raw = body.kind === "binary" ? hexDump(body.bytes) : body.text;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-3 border-b px-5 py-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-faint">{body.kind === "binary" ? "binary · hex" : body.kind}</span>
        {views.length > 1 && (
          <ToggleGroup
            type="single"
            size="sm"
            variant="outline"
            value={shown}
            onValueChange={(v) => v && setView(v as View)}
            aria-label="Body view"
          >
            {views.map((v) => (
              <ToggleGroupItem key={v} value={v} className="h-7 px-2.5 text-xs capitalize">
                {v}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
        <CopyButton className="ml-auto" text={body.kind === "json" && shown !== "raw" ? body.pretty : raw} label="Copy body" showLabel />
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {body.kind === "json" && shown === "tree" ? (
          <JsonTree value={body.value} />
        ) : body.kind === "json" && shown === "pretty" ? (
          <pre className="p-5 font-mono text-[13px] leading-relaxed">
            {highlightJson(body.pretty).map((t, i) => (
              <span key={i} className={TOKEN_CLASS[t.kind]}>
                {t.text}
              </span>
            ))}
          </pre>
        ) : body.kind === "form" && shown === "pretty" ? (
          <KeyValueTable rows={body.fields} />
        ) : (
          <pre className="whitespace-pre-wrap break-all p-5 font-mono text-[13px] leading-relaxed text-foreground/90">{raw}</pre>
        )}
      </div>
    </div>
  );
}

export function KeyValueTable({ rows, empty = "Nothing here." }: { rows: [string, string][]; empty?: string }) {
  if (rows.length === 0) return <p className="px-5 py-10 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <table className="w-full table-fixed border-collapse text-[13px]">
      <tbody>
        {rows.map(([k, v], i) => (
          <tr key={`${k}-${i}`} className="group border-b border-border/60 align-top transition-colors last:border-0 hover:bg-accent/40">
            <th scope="row" className="w-[34%] truncate px-5 py-2 text-left font-mono font-normal text-muted-foreground" title={k}>
              {k}
            </th>
            <td className="break-all py-2 pr-2 font-mono text-foreground">{v}</td>
            <td className="w-10 py-1 pr-3 opacity-0 transition-opacity duration-150 focus-within:opacity-100 group-hover:opacity-100">
              <CopyButton text={v} label={`Copy ${k}`} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
