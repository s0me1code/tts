import { config } from "dotenv"
import { eq } from "drizzle-orm"
import { resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { emptyTierBoard, moveVoice } from "../lib/tier-list"
import { upsertAccountFromWorkos } from "./accounts"
import { db } from "./index"
import { accounts } from "./schema"
import {
  createTierList,
  getTierListForViewer,
  listPublicTierLists,
  updateTierList,
} from "./tier-lists"
import { listVoiceCards, seedKokoroCatalog } from "./voices"

config({ path: resolve(import.meta.dirname, "../../.env") })
config({ path: resolve(import.meta.dirname, "../.env.local"), override: true })

const prefix = `test-tierlists-${Date.now()}`
const ids: string[] = []

describe("tier lists against hosted Postgres", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is required for tier list tests")
    }
    await seedKokoroCatalog()
  })

  afterAll(async () => {
    for (const workosUserId of ids) {
      await db().delete(accounts).where(eq(accounts.workosUserId, workosUserId))
    }
  })

  it("creates and updates a tier list board", async () => {
    const workosUserId = `${prefix}-board`
    ids.push(workosUserId)

    const account = await upsertAccountFromWorkos({
      workosUserId,
      email: "tiers@example.com",
    })
    const cards = await listVoiceCards()
    const first = cards[0]!
    const second = cards[1]!

    let board = emptyTierBoard()
    board = moveVoice(board, first.id, "S")
    board = moveVoice(board, second.id, "unranked")

    const created = await createTierList({
      accountId: account.id,
      name: "First rankings",
      visibility: "private",
      board,
    })
    expect(created.visibility).toBe("private")

    const loaded = await getTierListForViewer(created.id, account.id)
    expect(loaded?.board.S).toEqual([first.id])
    expect(loaded?.board.unranked).toEqual([second.id])
    expect(loaded?.isOwner).toBe(true)

    board = moveVoice(board, second.id, "A")
    await updateTierList({
      tierListId: created.id,
      accountId: account.id,
      visibility: "public",
      board,
    })

    const updated = await getTierListForViewer(created.id, null)
    expect(updated?.visibility).toBe("public")
    expect(updated?.board.A).toEqual([second.id])
  })

  it("hides private tier lists from other viewers", async () => {
    const ownerId = `${prefix}-owner-private`
    const otherId = `${prefix}-other-private`
    ids.push(ownerId, otherId)

    const owner = await upsertAccountFromWorkos({
      workosUserId: ownerId,
      email: "tier-owner-private@example.com",
    })
    const other = await upsertAccountFromWorkos({
      workosUserId: otherId,
      email: "tier-other-private@example.com",
    })

    const created = await createTierList({
      accountId: owner.id,
      name: "Secret ranks",
      visibility: "private",
    })

    expect(await getTierListForViewer(created.id, owner.id)).toMatchObject({
      name: "Secret ranks",
      isOwner: true,
    })
    expect(await getTierListForViewer(created.id, other.id)).toBeNull()
    expect(await getTierListForViewer(created.id, null)).toBeNull()

    await updateTierList({
      tierListId: created.id,
      accountId: owner.id,
      visibility: "public",
    })

    const asGuest = await getTierListForViewer(created.id, null)
    expect(asGuest?.name).toBe("Secret ranks")
    expect(asGuest?.isOwner).toBe(false)
  })

  it("lists public tier lists for other viewers", async () => {
    const ownerId = `${prefix}-owner-public`
    const otherId = `${prefix}-other-public`
    ids.push(ownerId, otherId)

    const owner = await upsertAccountFromWorkos({
      workosUserId: ownerId,
      email: "tier-owner-public@example.com",
    })
    const other = await upsertAccountFromWorkos({
      workosUserId: otherId,
      email: "tier-other-public@example.com",
    })

    const published = await createTierList({
      accountId: owner.id,
      name: "Shared ranks",
      visibility: "public",
    })
    await createTierList({
      accountId: owner.id,
      name: "Still private ranks",
      visibility: "private",
    })

    const forOther = await listPublicTierLists(other.id)
    expect(forOther.some((item) => item.id === published.id)).toBe(true)
    expect(forOther.some((item) => item.name === "Still private ranks")).toBe(
      false
    )

    const forOwner = await listPublicTierLists(owner.id)
    expect(forOwner.some((item) => item.id === published.id)).toBe(false)
  })
})
