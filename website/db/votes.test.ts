import { config } from "dotenv"
import { eq } from "drizzle-orm"
import { resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import {
  setCommunitySharing,
  upsertAccountFromWorkos,
} from "./accounts"
import { db } from "./index"
import { accounts } from "./schema"
import { createTierList } from "./tier-lists"
import {
  getVoiceVoteStates,
  toggleTierListVote,
  toggleVoiceVote,
} from "./votes"
import { listVoiceCards, seedKokoroCatalog } from "./voices"

config({ path: resolve(import.meta.dirname, "../../.env") })
config({ path: resolve(import.meta.dirname, "../.env.local"), override: true })

const prefix = `test-votes-${Date.now()}`
const ids: string[] = []

describe("votes against hosted Postgres", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is required for vote tests")
    }
    await seedKokoroCatalog()
  })

  afterAll(async () => {
    for (const workosUserId of ids) {
      await db().delete(accounts).where(eq(accounts.workosUserId, workosUserId))
    }
  })

  it("gates votes behind approved community sharing", async () => {
    const workosUserId = `${prefix}-gate`
    ids.push(workosUserId)

    const account = await upsertAccountFromWorkos({
      workosUserId,
      email: "votes@example.com",
    })
    const voice = (await listVoiceCards())[0]!
    const tierList = await createTierList({
      accountId: account.id,
      name: "Vote me",
      visibility: "public",
    })

    await expect(
      toggleVoiceVote({
        voiceId: voice.id,
        accountId: account.id,
        sharing: account.communitySharing,
      })
    ).rejects.toThrow(/approval required/)

    await setCommunitySharing(workosUserId, "approved")
    const approved = await upsertAccountFromWorkos({
      workosUserId,
      email: "votes@example.com",
    })

    const cast = await toggleVoiceVote({
      voiceId: voice.id,
      accountId: approved.id,
      sharing: "approved",
    })
    expect(cast).toEqual({ count: 1, viewerVoted: true })

    const states = await getVoiceVoteStates(
      [voice.id],
      approved.id,
      "approved"
    )
    expect(states[voice.id]).toEqual({ count: 1, viewerVoted: true })

    const removed = await toggleVoiceVote({
      voiceId: voice.id,
      accountId: approved.id,
      sharing: "approved",
    })
    expect(removed).toEqual({ count: 0, viewerVoted: false })

    const tierVote = await toggleTierListVote({
      tierListId: tierList.id,
      accountId: approved.id,
      sharing: "approved",
    })
    expect(tierVote.viewerVoted).toBe(true)
    expect(tierVote.count).toBe(1)
  })
})
