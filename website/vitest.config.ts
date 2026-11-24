import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    include: ["db/**/*.test.ts", "lib/**/*.test.ts"],
    exclude: ["e2e/**", "node_modules/**", ".next/**"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
})

