import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Default project = UNIT tests (pure functions, no DB).
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    name: "unit",
    include: ["src/**/*.test.ts"],
    exclude: ["**/node_modules/**", "src/**/*.integration.test.ts"],
    environment: "node",
  },
});
