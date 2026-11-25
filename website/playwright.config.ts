import { config as loadEnv } from "dotenv"
import { defineConfig, devices } from "@playwright/test"
import { resolve } from "node:path"

loadEnv({ path: resolve(import.meta.dirname, "../.env") })
loadEnv({ path: resolve(import.meta.dirname, ".env.local"), override: true })

const required = [
  "DATABASE_URL",
  "WORKOS_CLIENT_ID",
  "WORKOS_API_KEY",
  "WORKOS_COOKIE_PASSWORD",
  "NEXT_PUBLIC_WORKOS_REDIRECT_URI",
] as const

for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Playwright blocked: missing ${key} in website/.env.local`)
  }
}

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: "list",
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "pnpm dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
