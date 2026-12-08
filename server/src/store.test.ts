import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, expect, it } from "vitest";
import { Store } from "./store.js";

let dir: string | undefined;
afterEach(() => dir && rmSync(dir, { recursive: true, force: true }));

it("upgrades a v0.1 database (no verify column) in place", () => {
  dir = mkdtempSync(join(tmpdir(), "hooklens-"));
  const path = join(dir, "old.db");
  const old = new DatabaseSync(path);
  old.exec("CREATE TABLE inboxes (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at INTEGER NOT NULL, response TEXT)");
  old.prepare("INSERT INTO inboxes VALUES ('abc', 'Old inbox', 1, NULL)").run();
  old.close();

  const store = new Store(path);
  expect(store.getInbox("abc")).toMatchObject({ name: "Old inbox", verify: null });
  expect(store.setVerifier("abc", { provider: "slack", secret: "shh-1234" })).toBe(true);
  expect(store.getInbox("abc")?.verify).toEqual({ provider: "slack", secretHint: "…1234" });
  store.close();
});
