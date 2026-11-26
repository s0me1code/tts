import { and, eq, inArray, sql } from "drizzle-orm"

import { canSeeCommunityData } from "./accounts"
import { db } from "./index"
import {
  accounts,
  tierListVotes,
  voiceVotes,
  type CommunitySharing,
} from "./schema"

export type VoteState = {
  count: number
  viewerVoted: boolean
}

function assertCanVote(sharing: CommunitySharing) {
  if (!canSeeCommunityData(sharing)) {
    throw new Error("community sharing approval required to vote")
  }
}

export async function getVoiceVoteStates(
  voiceIds: string[],
  viewerAccountId: string | null,
  sharing: CommunitySharing | null
): Promise<Record<string, VoteState>> {
  if (!canSeeCommunityData(sharing) || voiceIds.length === 0) {
    return {}
  }

  const database = db()
  const counts = await database
    .select({
      voiceId: voiceVotes.voiceId,
      count: sql<number>`count(*)::int`,
    })
    .from(voiceVotes)
    .where(inArray(voiceVotes.voiceId, voiceIds))
    .groupBy(voiceVotes.voiceId)

  const voted = new Set<string>()
  if (viewerAccountId) {
    const mine = await database
      .select({ voiceId: voiceVotes.voiceId })
      .from(voiceVotes)
      .where(
        and(
          eq(voiceVotes.accountId, viewerAccountId),
          inArray(voiceVotes.voiceId, voiceIds)
        )
      )
    for (const row of mine) voted.add(row.voiceId)
  }

  const result: Record<string, VoteState> = {}
  for (const id of voiceIds) {
    result[id] = { count: 0, viewerVoted: voted.has(id) }
  }
  for (const row of counts) {
    result[row.voiceId] = {
      count: row.count,
      viewerVoted: voted.has(row.voiceId),
    }
  }
  return result
}

export async function toggleVoiceVote(input: {
  voiceId: string
  accountId: string
  sharing: CommunitySharing
}): Promise<VoteState> {
  assertCanVote(input.sharing)
  const database = db()

  const [existing] = await database
    .select()
    .from(voiceVotes)
    .where(
      and(
        eq(voiceVotes.voiceId, input.voiceId),
        eq(voiceVotes.accountId, input.accountId)
      )
    )
    .limit(1)

  if (existing) {
    await database
      .delete(voiceVotes)
      .where(
        and(
          eq(voiceVotes.voiceId, input.voiceId),
          eq(voiceVotes.accountId, input.accountId)
        )
      )
  } else {
    await database.insert(voiceVotes).values({
      voiceId: input.voiceId,
      accountId: input.accountId,
      value: 1,
    })
  }

  const states = await getVoiceVoteStates(
    [input.voiceId],
    input.accountId,
    input.sharing
  )
  return states[input.voiceId] ?? { count: 0, viewerVoted: false }
}

export async function getTierListVoteStates(
  tierListIds: string[],
  viewerAccountId: string | null,
  sharing: CommunitySharing | null
): Promise<Record<string, VoteState>> {
  if (!canSeeCommunityData(sharing) || tierListIds.length === 0) {
    return {}
  }

  const database = db()
  const counts = await database
    .select({
      tierListId: tierListVotes.tierListId,
      count: sql<number>`count(*)::int`,
    })
    .from(tierListVotes)
    .where(inArray(tierListVotes.tierListId, tierListIds))
    .groupBy(tierListVotes.tierListId)

  const voted = new Set<string>()
  if (viewerAccountId) {
    const mine = await database
      .select({ tierListId: tierListVotes.tierListId })
      .from(tierListVotes)
      .where(
        and(
          eq(tierListVotes.accountId, viewerAccountId),
          inArray(tierListVotes.tierListId, tierListIds)
        )
      )
    for (const row of mine) voted.add(row.tierListId)
  }

  const result: Record<string, VoteState> = {}
  for (const id of tierListIds) {
    result[id] = { count: 0, viewerVoted: voted.has(id) }
  }
  for (const row of counts) {
    result[row.tierListId] = {
      count: row.count,
      viewerVoted: voted.has(row.tierListId),
    }
  }
  return result
}

export async function toggleTierListVote(input: {
  tierListId: string
  accountId: string
  sharing: CommunitySharing
}): Promise<VoteState> {
  assertCanVote(input.sharing)
  const database = db()

  const [existing] = await database
    .select()
    .from(tierListVotes)
    .where(
      and(
        eq(tierListVotes.tierListId, input.tierListId),
        eq(tierListVotes.accountId, input.accountId)
      )
    )
    .limit(1)

  if (existing) {
    await database
      .delete(tierListVotes)
      .where(
        and(
          eq(tierListVotes.tierListId, input.tierListId),
          eq(tierListVotes.accountId, input.accountId)
        )
      )
  } else {
    await database.insert(tierListVotes).values({
      tierListId: input.tierListId,
      accountId: input.accountId,
      value: 1,
    })
  }

  const states = await getTierListVoteStates(
    [input.tierListId],
    input.accountId,
    input.sharing
  )
  return states[input.tierListId] ?? { count: 0, viewerVoted: false }
}

/** Ensures the account row still exists before voting (defensive). */
export async function getAccountSharing(
  accountId: string
): Promise<CommunitySharing | null> {
  const [row] = await db()
    .select({ communitySharing: accounts.communitySharing })
    .from(accounts)
    .where(eq(accounts.id, accountId))
    .limit(1)
  return row?.communitySharing ?? null
}
