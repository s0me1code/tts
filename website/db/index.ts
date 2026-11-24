import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"

import * as schema from "./schema"

function databaseUrl(): string {
  const url = process.env.DATABASE_URL
  if (!url) {
    throw new Error("DATABASE_URL is required")
  }
  return url
}

const globalForDb = globalThis as unknown as {
  postgresClient?: ReturnType<typeof postgres>
}

function client() {
  if (!globalForDb.postgresClient) {
    globalForDb.postgresClient = postgres(databaseUrl(), { prepare: false })
  }
  return globalForDb.postgresClient
}

export function db() {
  return drizzle(client(), { schema })
}

export { schema }
