import { config } from "dotenv"
import { eq } from "drizzle-orm"
import { resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { upsertAccountFromWorkos } from "./accounts"
import { db } from "./index"
import { accounts } from "./schema"
import {
  createTierList,
  getTierListForViewer,
  updateTierList,
} from "./tier-lists"
import { emptyTierBoard, moveVoice } from "../lib/tier-list"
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
})
