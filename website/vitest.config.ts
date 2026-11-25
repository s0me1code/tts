import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    include: ["db/**/*.test.ts", "lib/**/*.test.ts"],
    exclude: ["e2e/**", "node_modules/**", ".next/**"],
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
})

