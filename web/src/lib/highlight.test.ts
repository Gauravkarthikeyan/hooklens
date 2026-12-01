import { describe, expect, it } from "vitest";
import { highlightJson } from "./highlight";

describe("highlightJson", () => {
  it("tells keys from string values and keeps every character", () => {
    const text = '{\n  "id": "evt_1",\n  "amount": -12.5e2,\n  "live": false,\n  "tags": ["a\\"b", null]\n}';
    const tokens = highlightJson(text);
    expect(tokens.map((t) => t.text).join("")).toBe(text);
    expect(tokens.filter((t) => t.kind === "key").map((t) => t.text)).toEqual(['"id"', '"amount"', '"live"', '"tags"']);
    expect(tokens.filter((t) => t.kind === "string").map((t) => t.text)).toEqual(['"evt_1"', '"a\\"b"']);
    expect(tokens.find((t) => t.kind === "number")?.text).toBe("-12.5e2");
    expect(tokens.filter((t) => t.kind === "literal").map((t) => t.text)).toEqual(["false", "null"]);
  });
});
