import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm"

import { affordabilityForVoice } from "@/lib/voice-affordability"
import {
  emptyTierBoard,
  isTierListTier,
  type TierBoard,
  type TierListTier,
  TIER_LIST_TIERS,
} from "../lib/tier-list"

import { db } from "./index"
import {
  accounts,
  models,
  tags,
  tierEntries,
  tierLists,
  voiceTags,
  voices,
  type TierList,
  type Visibility,
} from "./schema"
import type { VoiceCard } from "./voice-types"

export type TierListSummary = TierList & {
  entryCount: number
  ownerEmail: string
  voteCount?: number
  viewerVoted?: boolean
}

export type TierListDetail = TierListSummary & {
  board: TierBoard
  voicesById: Record<string, VoiceCard>
  isOwner: boolean
}

function boardFromEntries(
  entries: Array<{ voiceId: string; tier: string; position: number }>
): TierBoard {
  const board = emptyTierBoard()
  const sorted = [...entries].sort((a, b) => a.position - b.position)
  for (const entry of sorted) {
    if (!isTierListTier(entry.tier)) continue
    board[entry.tier].push(entry.voiceId)
  }
  return board
}

function flattenBoard(
  board: TierBoard
): Array<{ voiceId: string; tier: TierListTier; position: number }> {
  const rows: Array<{ voiceId: string; tier: TierListTier; position: number }> =
    []
  const seen = new Set<string>()
  for (const tier of TIER_LIST_TIERS) {
    board[tier].forEach((voiceId, position) => {
      if (seen.has(voiceId)) return
      seen.add(voiceId)
      rows.push({ voiceId, tier, position })
    })
  }
  return rows
}

export async function listMineTierLists(
  accountId: string
): Promise<TierListSummary[]> {
  const rows = await db()
    .select({
      tierList: tierLists,
      entryCount: sql<number>`count(${tierEntries.voiceId})::int`,
      ownerEmail: accounts.email,
    })
    .from(tierLists)
    .innerJoin(accounts, eq(accounts.id, tierLists.accountId))
    .leftJoin(tierEntries, eq(tierEntries.tierListId, tierLists.id))
    .where(eq(tierLists.accountId, accountId))
    .groupBy(tierLists.id, accounts.email)
    .orderBy(desc(tierLists.updatedAt))

  return rows.map((row) => ({
    ...row.tierList,
    entryCount: row.entryCount,
    ownerEmail: row.ownerEmail,
  }))
}

export async function listPublicTierLists(
  excludeAccountId?: string | null
): Promise<TierListSummary[]> {
  const conditions = [eq(tierLists.visibility, "public")]
  if (excludeAccountId) {
    conditions.push(ne(tierLists.accountId, excludeAccountId))
  }

  const rows = await db()
    .select({
      tierList: tierLists,
      entryCount: sql<number>`count(distinct ${tierEntries.voiceId})::int`,
      ownerEmail: accounts.email,
    })
    .from(tierLists)
    .innerJoin(accounts, eq(accounts.id, tierLists.accountId))
    .leftJoin(tierEntries, eq(tierEntries.tierListId, tierLists.id))
    .where(and(...conditions))
    .groupBy(tierLists.id, accounts.email)
    .orderBy(desc(tierLists.updatedAt))

  return rows.map((row) => ({
    ...row.tierList,
    entryCount: row.entryCount,
    ownerEmail: row.ownerEmail,
  }))
}

async function loadVoicesByIds(
  voiceIds: string[]
): Promise<Record<string, VoiceCard>> {
  if (voiceIds.length === 0) return {}

  const rows = await db()
    .select({
      id: voices.id,
      name: voices.name,
      modelId: voices.modelId,
      modelName: models.name,
      engine: models.engine,
      engineVoiceId: voices.engineVoiceId,
      accountId: voices.accountId,
      visibility: voices.visibility,
      originalSampleKey: voices.originalSampleKey,
      processedSampleKey: voices.processedSampleKey,
      tagName: tags.name,
    })
    .from(voices)
    .innerJoin(models, eq(models.id, voices.modelId))
    .leftJoin(voiceTags, eq(voiceTags.voiceId, voices.id))
    .leftJoin(tags, eq(tags.id, voiceTags.tagId))
    .where(inArray(voices.id, voiceIds))

  const byId: Record<string, VoiceCard> = {}
  for (const row of rows) {
    const existing = byId[row.id]
    if (existing) {
      if (row.tagName && !existing.tags.includes(row.tagName)) {
        existing.tags.push(row.tagName)
      }
      continue
    }
    const afford = affordabilityForVoice({
      modelId: row.modelId,
      engine: row.engine,
    })
    byId[row.id] = {
      id: row.id,
      name: row.name,
      modelId: row.modelId,
      modelName: row.modelName,
      engine: row.engine,
      engineVoiceId: row.engineVoiceId,
      hasOriginalSample: Boolean(row.originalSampleKey),
      hasProcessedSample: Boolean(row.processedSampleKey),
      tags: row.tagName ? [row.tagName] : [],
      delivery: afford.delivery,
      freeTierNote: afford.freeTierNote,
      tryUrl: afford.tryUrl,
      visibility: row.visibility,
      isCloned: row.accountId != null,
      isMine: false,
    }
  }
  return byId
}

export async function getTierListForViewer(
  tierListId: string,
  viewerAccountId: string | null
): Promise<TierListDetail | null> {
  const database = db()
  const [row] = await database
    .select({
      tierList: tierLists,
      ownerEmail: accounts.email,
    })
    .from(tierLists)
    .innerJoin(accounts, eq(accounts.id, tierLists.accountId))
    .where(eq(tierLists.id, tierListId))
    .limit(1)

  if (!row) return null

  const isOwner = viewerAccountId === row.tierList.accountId
  if (row.tierList.visibility === "private" && !isOwner) {
    return null
  }

  const entries = await database
    .select({
      voiceId: tierEntries.voiceId,
      tier: tierEntries.tier,
      position: tierEntries.position,
    })
    .from(tierEntries)
    .where(eq(tierEntries.tierListId, tierListId))
    .orderBy(asc(tierEntries.position))

  const board = boardFromEntries(entries)
  const voicesById = await loadVoicesByIds(entries.map((e) => e.voiceId))

  return {
    ...row.tierList,
    entryCount: entries.length,
    ownerEmail: row.ownerEmail,
    board,
    voicesById,
    isOwner,
  }
}

export async function createTierList(input: {
  accountId: string
  name: string
  visibility?: Visibility
  board?: TierBoard
}): Promise<TierList> {
  const name = input.name.trim()
  if (!name) throw new Error("tier list name is required")

  const database = db()
  return database.transaction(async (tx) => {
    const [row] = await tx
      .insert(tierLists)
      .values({
        accountId: input.accountId,
        name,
        visibility: input.visibility ?? "private",
      })
      .returning()
    if (!row) throw new Error("failed to create tier list")

    const entries = flattenBoard(input.board ?? emptyTierBoard())
    if (entries.length > 0) {
      await tx.insert(tierEntries).values(
        entries.map((entry) => ({
          tierListId: row.id,
          voiceId: entry.voiceId,
          tier: entry.tier,
          position: entry.position,
        }))
      )
    }
    return row
  })
}

export async function updateTierList(input: {
  tierListId: string
  accountId: string
  name?: string
  visibility?: Visibility
  board?: TierBoard
}): Promise<TierList> {
  const database = db()
  return database.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(tierLists)
      .where(
        and(
          eq(tierLists.id, input.tierListId),
          eq(tierLists.accountId, input.accountId)
        )
      )
      .limit(1)
    if (!existing) throw new Error("tier list not found")

    const patch: Partial<typeof tierLists.$inferInsert> = {
      updatedAt: new Date(),
    }
    if (input.name !== undefined) {
      const name = input.name.trim()
      if (!name) throw new Error("tier list name is required")
      patch.name = name
    }
    if (input.visibility !== undefined) {
      patch.visibility = input.visibility
    }

    const [row] = await tx
      .update(tierLists)
      .set(patch)
      .where(eq(tierLists.id, input.tierListId))
      .returning()
    if (!row) throw new Error("failed to update tier list")

    if (input.board) {
      await tx
        .delete(tierEntries)
        .where(eq(tierEntries.tierListId, input.tierListId))
      const entries = flattenBoard(input.board)
      if (entries.length > 0) {
        await tx.insert(tierEntries).values(
          entries.map((entry) => ({
            tierListId: input.tierListId,
            voiceId: entry.voiceId,
            tier: entry.tier,
            position: entry.position,
          }))
        )
      }
    }

    return row
  })
}

export async function deleteTierList(input: {
  tierListId: string
  accountId: string
}): Promise<void> {
  const deleted = await db()
    .delete(tierLists)
    .where(
      and(
        eq(tierLists.id, input.tierListId),
        eq(tierLists.accountId, input.accountId)
      )
    )
    .returning({ id: tierLists.id })
  if (deleted.length === 0) throw new Error("tier list not found")
}
