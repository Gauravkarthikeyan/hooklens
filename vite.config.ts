import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The frontend lives in web/; in dev, API and capture calls go to the server on 8787.
export default defineConfig({
  root: "web",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./web/src", import.meta.url)) },
  },
  server: {
    proxy: { "/api": "http://localhost:8787", "/h": "http://localhost:8787" },
  },
  build: { outDir: "dist", emptyOutDir: true },
});
