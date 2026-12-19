import { defineConfig } from "vite";

// Start the exact same module the app imports while the React chunk is in flight.
// Vite hashes both entries. ES module caching keeps one read and one worker.
export default defineConfig({
  build: {
    rollupOptions: { input: { index: "index.html", store: "store.ts" } },
  },
  plugins: [
    {
      name: "early-local-source",
      transformIndexHtml(html, context) {
        const entry = Object.values(context.bundle ?? {}).find(
          (chunk) =>
            chunk.type === "chunk" && chunk.isEntry && chunk.name === "store",
        );
        if (!entry) return html;
        return [
          {
            tag: "script",
            attrs: { type: "module", async: true, src: "/" + entry.fileName },
            injectTo: "head-prepend",
          },
        ];
      },
    },
  ],
});
