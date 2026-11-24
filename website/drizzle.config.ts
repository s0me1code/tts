import { config } from "dotenv"
import { defineConfig } from "drizzle-kit"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = dirname(fileURLToPath(import.meta.url))

config({ path: resolve(root, "../.env") })
config({ path: resolve(root, ".env.local"), override: true })

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required for drizzle")
}

export default defineConfig({
  schema: "./db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
})
