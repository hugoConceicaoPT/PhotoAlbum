import { defineConfig } from "vitest/config";

// Opt-in tests that run real SQL against a LOCAL PostgreSQL (see docs/database-migrations.md).
// Not part of `npm test`: they need LOCAL_TEST_ADMIN_URL and a local server.
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/integration/**/*.itest.ts"],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
