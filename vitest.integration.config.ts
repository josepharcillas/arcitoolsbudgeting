import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// INTEGRATION tests: hit a real Postgres (Docker). Run serially so RLS session
// state and row visibility stay deterministic.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    name: "integration",
    include: ["src/**/*.integration.test.ts"],
    exclude: ["**/node_modules/**"],
    environment: "node",
    setupFiles: ["./src/server/test.setup.ts"],
    fileParallelism: false,
    hookTimeout: 60_000,
    testTimeout: 30_000,
  },
});
