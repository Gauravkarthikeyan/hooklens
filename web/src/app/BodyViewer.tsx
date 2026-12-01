import { useState } from "react";
import { cn } from "../lib/cn";
import { decodeBody, hexDump } from "../lib/format";
import { highlightJson, type TokenKind } from "../lib/highlight";
import { CopyButton } from "../ui/CopyButton";

const TOKEN_CLASS: Record<TokenKind, string> = {
  key: "text-get",
  string: "text-post",
  number: "text-put",
  literal: "text-patch",
  punct: "text-faint",
  space: "",
};

type View = "pretty" | "raw";

export function BodyViewer({ bodyBase64, contentType }: { bodyBase64: string; contentType: string | null }) {
  const body = decodeBody(bodyBase64, contentType);
  const [view, setView] = useState<View>("pretty");

  if (body.kind === "empty") {
    return <p className="px-5 py-10 text-center text-sm text-muted">No body. This request carried headers only.</p>;
  }

  const canPretty = body.kind === "json" || body.kind === "form";
  const raw = body.kind === "binary" ? hexDump(body.bytes) : body.text;
  const shown = canPretty && view === "pretty" ? "pretty" : "raw";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b border-line px-5 py-2">
        <span className="font-mono text-xs uppercase text-faint">{body.kind === "binary" ? "binary · hex" : body.kind}</span>
        {canPretty && (
          <div className="ml-2 inline-flex rounded-md border border-line p-0.5" role="group" aria-label="Body view">
            {(["pretty", "raw"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={shown === v}
                onClick={() => setView(v)}
                className={cn(
                  "rounded px-2 py-0.5 text-xs capitalize transition-colors duration-150",
                  shown === v ? "bg-raised text-fg" : "text-muted hover:text-fg",
                )}
              >
                {v}
              </button>
            ))}
          </div>
        )}
        <CopyButton className="ml-auto" text={body.kind === "json" && shown === "pretty" ? body.pretty : raw} label="Copy body" showLabel />
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {body.kind === "json" && shown === "pretty" ? (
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
          <pre className="whitespace-pre-wrap break-all p-5 font-mono text-[13px] leading-relaxed text-fg/90">{raw}</pre>
        )}
      </div>
    </div>
  );
}

export function KeyValueTable({ rows, empty = "Nothing here." }: { rows: [string, string][]; empty?: string }) {
  if (rows.length === 0) return <p className="px-5 py-10 text-center text-sm text-muted">{empty}</p>;
  return (
    <table className="w-full table-fixed border-collapse text-[13px]">
      <tbody>
        {rows.map(([k, v], i) => (
          <tr key={`${k}-${i}`} className="group border-b border-line/60 align-top last:border-0">
            <th scope="row" className="w-[34%] truncate px-5 py-2 text-left font-mono font-normal text-muted" title={k}>
              {k}
            </th>
            <td className="break-all py-2 pr-2 font-mono text-fg">{v}</td>
            <td className="w-10 py-1 pr-3 opacity-0 transition-opacity duration-150 focus-within:opacity-100 group-hover:opacity-100">
              <CopyButton text={v} label={`Copy ${k}`} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
