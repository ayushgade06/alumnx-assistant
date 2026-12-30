import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // "server-only" throws outside React Server Components, so tests use an empty module.
      "server-only": fileURLToPath(new URL("./tests/empty.ts", import.meta.url)),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    env: {
      GEMINI_FDE_TALENT_HUNT_KEY: "test",
      GEMINI_BASE_URL: "https://example.test",
      DATABASE_URL: "postgresql://user:pass@example.test/db",
      SESSION_SECRET: "test-secret-test-secret-test-secret",
      DASHBOARD_USER: "tester",
      DASHBOARD_PASSWORD: "password-for-tests",
    },
  },
});
