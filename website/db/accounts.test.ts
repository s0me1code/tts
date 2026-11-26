import { config } from "dotenv"
import { eq } from "drizzle-orm"
import { resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import {
  canSeeCommunityData,
  getAccountByWorkosUserId,
  setCommunitySharing,
  upsertAccountFromWorkos,
} from "./accounts"
import { db } from "./index"
import { accounts } from "./schema"

config({ path: resolve(import.meta.dirname, "../../.env") })
config({ path: resolve(import.meta.dirname, "../.env.local"), override: true })

const prefix = `test-auth-${Date.now()}`
const ids: string[] = []

describe("accounts against hosted Postgres", () => {
  beforeAll(() => {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is required for account tests")
    }
  })

  afterAll(async () => {
    for (const workosUserId of ids) {
      await db().delete(accounts).where(eq(accounts.workosUserId, workosUserId))
    }
  })

  it("upserts an account keyed by the WorkOS user id", async () => {
    const workosUserId = `${prefix}-upsert`
    ids.push(workosUserId)

    const created = await upsertAccountFromWorkos({
      workosUserId,
      email: "upsert@example.com",
    })

    expect(created.workosUserId).toBe(workosUserId)
    expect(created.email).toBe("upsert@example.com")
    expect(created.communitySharing).toBe("pending")
    expect(created.favoritesCollectionId).toBeTruthy()

    const again = await upsertAccountFromWorkos({
      workosUserId,
      email: "renamed@example.com",
    })

    expect(again.id).toBe(created.id)
    expect(again.email).toBe("renamed@example.com")
    expect(again.communitySharing).toBe("pending")
    expect(again.favoritesCollectionId).toBe(created.favoritesCollectionId)

    const loaded = await getAccountByWorkosUserId(workosUserId)
    expect(loaded?.id).toBe(created.id)
  })

  it("allows declined to become approved, and blocks approved to declined", async () => {
    const workosUserId = `${prefix}-sharing`
    ids.push(workosUserId)

    await upsertAccountFromWorkos({
      workosUserId,
      email: "share@example.com",
    })

    const declined = await setCommunitySharing(workosUserId, "declined")
    expect(declined.communitySharing).toBe("declined")
    expect(canSeeCommunityData(declined.communitySharing)).toBe(false)

    const approved = await setCommunitySharing(workosUserId, "approved")
    expect(approved.communitySharing).toBe("approved")
    expect(canSeeCommunityData(approved.communitySharing)).toBe(true)

    await expect(
      setCommunitySharing(workosUserId, "declined")
    ).rejects.toThrow(/cannot return to declined/)

    const still = await getAccountByWorkosUserId(workosUserId)
    expect(still?.communitySharing).toBe("approved")
  })
})
