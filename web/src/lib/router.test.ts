import { describe, expect, it, vi } from "vitest";

vi.stubGlobal("window", { addEventListener: () => {}, location: { pathname: "/" } });
const { parseRoute, routePath } = await import("./router");

describe("router", () => {
  it("round-trips routes", () => {
    for (const r of [{}, { inboxId: "abc_-1" }, { inboxId: "abc", requestId: "r-9" }]) {
      expect(parseRoute(routePath(r))).toEqual(r);
    }
  });

  it("ignores unknown paths", () => {
    expect(parseRoute("/nope")).toEqual({});
    expect(parseRoute("/inbox/")).toEqual({});
  });
});
