import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// Kept apart from vite.config.ts so tests don't start the React Router build plugin.
export default defineConfig({
  resolve: {
    alias: { "~": fileURLToPath(new URL("./app", import.meta.url)) },
  },
  test: { environment: "node" },
});
