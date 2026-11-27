import { config } from "dotenv"
import { eq } from "drizzle-orm"
import { resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { upsertAccountFromWorkos } from "./accounts"
import {
  createCollection,
  deleteCollection,
  getCollectionForViewer,
  listMineCollections,
  listPublicCollections,
  setVoiceInCollection,
  setVoicesInCollection,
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
    })
    expect(collection.visibility).toBe("private")

    await setVoiceInCollection({
      accountId: account.id,
      collectionId: collection.id,
      voiceId: voice!.id,
      included: true,
    })

    const mine = await listMineCollections(account.id)
    const custom = mine.find((item) => item.id === collection.id)
    expect(custom?.voiceCount).toBe(1)
    expect(custom?.visibility).toBe("private")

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

  it("adds multiple voices to a collection in one call", async () => {
    const workosUserId = `${prefix}-bulk`
    ids.push(workosUserId)

    const account = await upsertAccountFromWorkos({
      workosUserId,
      email: "bulk@example.com",
    })
    const cards = await listVoiceCards()
    expect(cards.length).toBeGreaterThanOrEqual(2)
    const voiceIds = cards.slice(0, 2).map((card) => card.id)

    const collection = await createCollection({
      accountId: account.id,
      name: "Bulk picks",
    })

    await setVoicesInCollection({
      accountId: account.id,
      collectionId: collection.id,
      voiceIds,
      included: true,
    })

    const mine = await listMineCollections(account.id)
    expect(mine.find((item) => item.id === collection.id)?.voiceCount).toBe(2)

    await setVoicesInCollection({
      accountId: account.id,
      collectionId: collection.id,
      voiceIds: [voiceIds[0]!],
      included: false,
    })

    const after = await listMineCollections(account.id)
    expect(after.find((item) => item.id === collection.id)?.voiceCount).toBe(1)
  })

  it("hides private collections from other viewers", async () => {
    const ownerId = `${prefix}-owner-private`
    const otherId = `${prefix}-other-private`
    ids.push(ownerId, otherId)

    const owner = await upsertAccountFromWorkos({
      workosUserId: ownerId,
      email: "owner-private@example.com",
    })
    const other = await upsertAccountFromWorkos({
      workosUserId: otherId,
      email: "other-private@example.com",
    })

    const collection = await createCollection({
      accountId: owner.id,
      name: "Secret picks",
      visibility: "private",
    })

    const asOwner = await getCollectionForViewer(collection.id, owner.id)
    expect(asOwner?.name).toBe("Secret picks")

    expect(await getCollectionForViewer(collection.id, other.id)).toBeNull()
    expect(await getCollectionForViewer(collection.id, null)).toBeNull()

    await updateCollection({
      collectionId: collection.id,
      accountId: owner.id,
      visibility: "public",
    })

    const asGuest = await getCollectionForViewer(collection.id, null)
    expect(asGuest?.name).toBe("Secret picks")
    expect(asGuest?.visibility).toBe("public")
  })

  it("lists public collections for other viewers", async () => {
    const ownerId = `${prefix}-owner-public`
    const otherId = `${prefix}-other-public`
    ids.push(ownerId, otherId)

    const owner = await upsertAccountFromWorkos({
      workosUserId: ownerId,
      email: "owner-public@example.com",
    })
    const other = await upsertAccountFromWorkos({
      workosUserId: otherId,
      email: "other-public@example.com",
    })

    const published = await createCollection({
      accountId: owner.id,
      name: "Shared lightweight",
      visibility: "public",
    })
    await createCollection({
      accountId: owner.id,
      name: "Still private",
      visibility: "private",
    })

    const forOther = await listPublicCollections(other.id)
    expect(forOther.some((item) => item.id === published.id)).toBe(true)
    expect(forOther.some((item) => item.name === "Still private")).toBe(false)

    const forOwner = await listPublicCollections(owner.id)
    expect(forOwner.some((item) => item.id === published.id)).toBe(false)
  })
})
