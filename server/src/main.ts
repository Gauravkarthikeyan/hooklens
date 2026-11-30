import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { createApp } from "./app.js";
import { Store } from "./store.js";

const port = Number(process.env.PORT ?? 8787);
const dbPath = process.env.HOOKLENS_DB ?? "hooklens.db";
const token = process.env.HOOKLENS_TOKEN || undefined;
const maxPerInbox = Number(process.env.HOOKLENS_MAX_PER_INBOX ?? 500);

const store = new Store(dbPath, maxPerInbox);
const app = createApp({ store, token });

// The built frontend (web/dist), with every unknown path falling back to the
// single-page app so deep links like /inbox/abc work on reload.
const webDist = join(dirname(fileURLToPath(import.meta.url)), "../../web/dist");
if (existsSync(webDist)) {
  const index = readFileSync(join(webDist, "index.html"), "utf8");
  app.use("/*", serveStatic({ root: webDist }));
  app.get("*", (c) => c.html(index));
}

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`hooklens listening on http://localhost:${info.port}`);
  console.log(`  database: ${dbPath}${token ? "  (admin API protected by HOOKLENS_TOKEN)" : ""}`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    store.close();
    process.exit(0);
  });
}
