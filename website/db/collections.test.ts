import { config } from "dotenv"
import { eq } from "drizzle-orm"
import { resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { upsertAccountFromWorkos } from "./accounts"
import {
  createCollection,
  deleteCollection,
  listMineCollections,
  setVoiceInCollection,
  updateCollection,
} from "./collections"
import { db } from "./index"
import { accounts } from "./schema"
import { listVoiceCards, seedKokoroCatalog } from "./voices"

config({ path: resolve(import.meta.dirname, "../../.env") })
config({ path: resolve(import.meta.dirname, "../.env.local"), override: true })

const prefix = `test-collections-${Date.now()}`
const ids: string[] = []

describe("collections against hosted Postgres", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is required for collection tests")
    }
    await seedKokoroCatalog()
  })

  afterAll(async () => {
    for (const workosUserId of ids) {
      await db().delete(accounts).where(eq(accounts.workosUserId, workosUserId))
    }
  })

  it("seeds Favorites on account upsert and protects it", async () => {
    const workosUserId = `${prefix}-favorites`
    ids.push(workosUserId)

    const account = await upsertAccountFromWorkos({
      workosUserId,
      email: "favorites@example.com",
    })

    expect(account.favoritesCollectionId).toBeTruthy()
    const mine = await listMineCollections(account.id)
    expect(mine[0]?.isFavorites).toBe(true)
    expect(mine[0]?.name).toBe("Favorites")

    await expect(
      updateCollection({
        collectionId: account.favoritesCollectionId!,
        accountId: account.id,
        name: "Renamed",
      })
    ).rejects.toThrow(/cannot be renamed/)

    await expect(
      deleteCollection({
        collectionId: account.favoritesCollectionId!,
        accountId: account.id,
      })
    ).rejects.toThrow(/cannot be deleted/)
  })

  it("creates custom collections and manages membership", async () => {
    const workosUserId = `${prefix}-custom`
    ids.push(workosUserId)

    const account = await upsertAccountFromWorkos({
      workosUserId,
      email: "custom@example.com",
    })
    const cards = await listVoiceCards()
    const voice = cards[0]
    expect(voice).toBeTruthy()

    const collection = await createCollection({
      accountId: account.id,
      name: "Lightweight",
      visibility: "public",
    })

    await setVoiceInCollection({
      accountId: account.id,
      collectionId: collection.id,
      voiceId: voice!.id,
      included: true,
    })

    const mine = await listMineCollections(account.id)
    const custom = mine.find((item) => item.id === collection.id)
    expect(custom?.voiceCount).toBe(1)
    expect(custom?.visibility).toBe("public")

    await setVoiceInCollection({
      accountId: account.id,
      collectionId: collection.id,
      voiceId: voice!.id,
      included: false,
    })

    const after = await listMineCollections(account.id)
    expect(after.find((item) => item.id === collection.id)?.voiceCount).toBe(0)

    await deleteCollection({
      collectionId: collection.id,
      accountId: account.id,
    })
  })
})
