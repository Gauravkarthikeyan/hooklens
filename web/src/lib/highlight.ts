export type TokenKind = "key" | "string" | "number" | "literal" | "punct" | "space";
export interface Token {
  kind: TokenKind;
  text: string;
}

// Order matters: a string followed by ":" is a key.
const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(true|false|null)|([{}[\],:])|(\s+)/g;

/** Tokenises JSON text (normally pretty-printed) for syntax colouring. */
export function highlightJson(text: string): Token[] {
  const out: Token[] = [];
  for (const m of text.matchAll(TOKEN)) {
    if (m[1] !== undefined) {
      if (m[2] !== undefined) {
        out.push({ kind: "key", text: m[1] }, { kind: "punct", text: m[2] });
      } else {
        out.push({ kind: "string", text: m[1] });
      }
    } else if (m[3] !== undefined) out.push({ kind: "number", text: m[3] });
    else if (m[4] !== undefined) out.push({ kind: "literal", text: m[4] });
    else if (m[5] !== undefined) out.push({ kind: "punct", text: m[5] });
    else out.push({ kind: "space", text: m[6]! });
  }
  return out;
}
