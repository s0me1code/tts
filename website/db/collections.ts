import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm"

import { affordabilityForVoice } from "@/lib/voice-affordability"

import { db } from "./index"
import {
  accounts,
  collectionVoices,
  collections,
  models,
  tags,
  voiceTags,
  voices,
  type Collection,
  type Visibility,
} from "./schema"
import type { VoiceCard } from "./voice-types"

export type CollectionSummary = Collection & {
  voiceCount: number
  ownerEmail: string
  isFavorites: boolean
}

export type CollectionDetail = CollectionSummary & {
  voices: VoiceCard[]
}

export async function listMineCollections(
  accountId: string
): Promise<CollectionSummary[]> {
  const database = db()
  const [account] = await database
    .select({ favoritesCollectionId: accounts.favoritesCollectionId })
    .from(accounts)
    .where(eq(accounts.id, accountId))
    .limit(1)

  const rows = await database
    .select({
      collection: collections,
      voiceCount: sql<number>`count(${collectionVoices.voiceId})::int`,
      ownerEmail: accounts.email,
    })
    .from(collections)
    .innerJoin(accounts, eq(accounts.id, collections.accountId))
    .leftJoin(
      collectionVoices,
      eq(collectionVoices.collectionId, collections.id)
    )
    .where(eq(collections.accountId, accountId))
    .groupBy(collections.id, accounts.email)
    .orderBy(asc(collections.createdAt))

  const favoritesId = account?.favoritesCollectionId ?? null
  const mapped = rows.map((row) => ({
    ...row.collection,
    voiceCount: row.voiceCount,
    ownerEmail: row.ownerEmail,
    isFavorites: row.collection.id === favoritesId,
  }))

  return mapped.sort((a, b) => {
    if (a.isFavorites !== b.isFavorites) return a.isFavorites ? -1 : 1
    return a.createdAt.getTime() - b.createdAt.getTime()
  })
}

export async function listPublicCollections(
  excludeAccountId?: string | null
): Promise<CollectionSummary[]> {
  const database = db()
  const conditions = [eq(collections.visibility, "public")]
  if (excludeAccountId) {
    conditions.push(ne(collections.accountId, excludeAccountId))
  }

  const rows = await database
    .select({
      collection: collections,
      voiceCount: sql<number>`count(${collectionVoices.voiceId})::int`,
      ownerEmail: accounts.email,
      favoritesCollectionId: accounts.favoritesCollectionId,
    })
    .from(collections)
    .innerJoin(accounts, eq(accounts.id, collections.accountId))
    .leftJoin(
      collectionVoices,
      eq(collectionVoices.collectionId, collections.id)
    )
    .where(and(...conditions))
    .groupBy(collections.id, accounts.email, accounts.favoritesCollectionId)
    .orderBy(desc(collections.updatedAt))

  return rows.map((row) => ({
    ...row.collection,
    voiceCount: row.voiceCount,
    ownerEmail: row.ownerEmail,
    isFavorites: row.collection.id === row.favoritesCollectionId,
  }))
}

export async function getCollectionForViewer(
  collectionId: string,
  viewerAccountId: string | null
): Promise<CollectionDetail | null> {
  const database = db()
  const [row] = await database
    .select({
      collection: collections,
      ownerEmail: accounts.email,
      favoritesCollectionId: accounts.favoritesCollectionId,
    })
    .from(collections)
    .innerJoin(accounts, eq(accounts.id, collections.accountId))
    .where(eq(collections.id, collectionId))
    .limit(1)

  if (!row) return null

  const isOwner = viewerAccountId === row.collection.accountId
  if (row.collection.visibility === "private" && !isOwner) {
    return null
  }

  const voiceRows = await database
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
      position: collectionVoices.position,
    })
    .from(collectionVoices)
    .innerJoin(voices, eq(voices.id, collectionVoices.voiceId))
    .innerJoin(models, eq(models.id, voices.modelId))
    .leftJoin(voiceTags, eq(voiceTags.voiceId, voices.id))
    .leftJoin(tags, eq(tags.id, voiceTags.tagId))
    .where(eq(collectionVoices.collectionId, collectionId))
    .orderBy(asc(collectionVoices.position), asc(voices.name))

  const byId = new Map<string, VoiceCard & { position: number }>()
  for (const voice of voiceRows) {
    const existing = byId.get(voice.id)
    if (existing) {
      if (voice.tagName && !existing.tags.includes(voice.tagName)) {
        existing.tags.push(voice.tagName)
      }
      continue
    }
    const afford = affordabilityForVoice({
      modelId: voice.modelId,
      engine: voice.engine,
    })
    byId.set(voice.id, {
      id: voice.id,
      name: voice.name,
      modelId: voice.modelId,
      modelName: voice.modelName,
      engine: voice.engine,
      engineVoiceId: voice.engineVoiceId,
      hasOriginalSample: Boolean(voice.originalSampleKey),
      hasProcessedSample: Boolean(voice.processedSampleKey),
      tags: voice.tagName ? [voice.tagName] : [],
      delivery: afford.delivery,
      freeTierNote: afford.freeTierNote,
      tryUrl: afford.tryUrl,
      visibility: voice.visibility,
      isCloned: voice.accountId != null,
      isMine: Boolean(
        viewerAccountId && voice.accountId === viewerAccountId
      ),
      position: voice.position,
    })
  }

  const voiceList: VoiceCard[] = [...byId.values()].map(
    ({ position: _position, ...card }) => card
  )

  return {
    ...row.collection,
    voiceCount: voiceList.length,
    ownerEmail: row.ownerEmail,
    isFavorites: row.collection.id === row.favoritesCollectionId,
    voices: voiceList,
  }
}

export async function createCollection(input: {
  accountId: string
  name: string
  visibility?: Visibility
}): Promise<Collection> {
  const name = input.name.trim()
  if (!name) throw new Error("collection name is required")

  const [row] = await db()
    .insert(collections)
    .values({
      accountId: input.accountId,
      name,
      visibility: input.visibility ?? "private",
    })
    .returning()

  if (!row) throw new Error("failed to create collection")
  return row
}

export async function updateCollection(input: {
  collectionId: string
  accountId: string
  name?: string
  visibility?: Visibility
}): Promise<Collection> {
  const database = db()
  const [account] = await database
    .select()
    .from(accounts)
    .where(eq(accounts.id, input.accountId))
    .limit(1)
  if (!account) throw new Error("account not found")

  const [existing] = await database
    .select()
    .from(collections)
    .where(
      and(
        eq(collections.id, input.collectionId),
        eq(collections.accountId, input.accountId)
      )
    )
    .limit(1)
  if (!existing) throw new Error("collection not found")

  const isFavorites = existing.id === account.favoritesCollectionId
  if (isFavorites && input.name !== undefined && input.name !== existing.name) {
    throw new Error("favorites collection cannot be renamed")
  }

  const patch: Partial<typeof collections.$inferInsert> = {
    updatedAt: new Date(),
  }
  if (input.name !== undefined && !isFavorites) {
    const name = input.name.trim()
    if (!name) throw new Error("collection name is required")
    patch.name = name
  }
  if (input.visibility !== undefined) {
    patch.visibility = input.visibility
  }

  const [row] = await database
    .update(collections)
    .set(patch)
    .where(eq(collections.id, input.collectionId))
    .returning()

  if (!row) throw new Error("failed to update collection")
  return row
}

export async function deleteCollection(input: {
  collectionId: string
  accountId: string
}): Promise<void> {
  const database = db()
  const [account] = await database
    .select()
    .from(accounts)
    .where(eq(accounts.id, input.accountId))
    .limit(1)
  if (!account) throw new Error("account not found")
  if (account.favoritesCollectionId === input.collectionId) {
    throw new Error("favorites collection cannot be deleted")
  }

  const deleted = await database
    .delete(collections)
    .where(
      and(
        eq(collections.id, input.collectionId),
        eq(collections.accountId, input.accountId)
      )
    )
    .returning({ id: collections.id })

  if (deleted.length === 0) throw new Error("collection not found")
}

export async function listCollectionsForPicker(
  accountId: string,
  voiceId?: string
): Promise<
  Array<{ id: string; name: string; isFavorites: boolean; hasVoice: boolean }>
> {
  const database = db()
  const [account] = await database
    .select({ favoritesCollectionId: accounts.favoritesCollectionId })
    .from(accounts)
    .where(eq(accounts.id, accountId))
    .limit(1)

  const rows = await database
    .select({
      id: collections.id,
      name: collections.name,
      createdAt: collections.createdAt,
    })
    .from(collections)
    .where(eq(collections.accountId, accountId))
    .orderBy(asc(collections.createdAt))

  const membershipIds = new Set<string>()
  if (voiceId) {
    const membership = await database
      .select({ collectionId: collectionVoices.collectionId })
      .from(collectionVoices)
      .innerJoin(collections, eq(collections.id, collectionVoices.collectionId))
      .where(
        and(
          eq(collections.accountId, accountId),
          eq(collectionVoices.voiceId, voiceId)
        )
      )
    for (const row of membership) membershipIds.add(row.collectionId)
  }

  const favoritesId = account?.favoritesCollectionId ?? null
  const mapped = rows.map((row) => ({
    id: row.id,
    name: row.name,
    isFavorites: row.id === favoritesId,
    hasVoice: membershipIds.has(row.id),
    createdAt: row.createdAt,
  }))

  mapped.sort((a, b) => {
    if (a.isFavorites !== b.isFavorites) return a.isFavorites ? -1 : 1
    return a.createdAt.getTime() - b.createdAt.getTime()
  })

  return mapped.map((entry) => ({
    id: entry.id,
    name: entry.name,
    isFavorites: entry.isFavorites,
    hasVoice: entry.hasVoice,
  }))
}

export async function listCollectionsContainingVoice(
  accountId: string,
  voiceId: string
): Promise<string[]> {
  const rows = await db()
    .select({ collectionId: collectionVoices.collectionId })
    .from(collectionVoices)
    .innerJoin(collections, eq(collections.id, collectionVoices.collectionId))
    .where(
      and(
        eq(collections.accountId, accountId),
        eq(collectionVoices.voiceId, voiceId)
      )
    )
  return rows.map((row) => row.collectionId)
}

/** voiceId -> collection ids that contain it for this account */
export async function listMembershipByVoiceId(
  accountId: string
): Promise<Record<string, string[]>> {
  const rows = await db()
    .select({
      voiceId: collectionVoices.voiceId,
      collectionId: collectionVoices.collectionId,
    })
    .from(collectionVoices)
    .innerJoin(collections, eq(collections.id, collectionVoices.collectionId))
    .where(eq(collections.accountId, accountId))

  const result: Record<string, string[]> = {}
  for (const row of rows) {
    const list = result[row.voiceId] ?? []
    list.push(row.collectionId)
    result[row.voiceId] = list
  }
  return result
}

export async function setVoiceInCollection(input: {
  accountId: string
  collectionId: string
  voiceId: string
  included: boolean
}): Promise<void> {
  const database = db()
  const [owned] = await database
    .select({ id: collections.id })
    .from(collections)
    .where(
      and(
        eq(collections.id, input.collectionId),
        eq(collections.accountId, input.accountId)
      )
    )
    .limit(1)
  if (!owned) throw new Error("collection not found")

  if (!input.included) {
    await database
      .delete(collectionVoices)
      .where(
        and(
          eq(collectionVoices.collectionId, input.collectionId),
          eq(collectionVoices.voiceId, input.voiceId)
        )
      )
    await database
      .update(collections)
      .set({ updatedAt: new Date() })
      .where(eq(collections.id, input.collectionId))
    return
  }

  const [{ maxPosition }] = await database
    .select({
      maxPosition: sql<number | null>`max(${collectionVoices.position})`,
    })
    .from(collectionVoices)
    .where(eq(collectionVoices.collectionId, input.collectionId))

  await database
    .insert(collectionVoices)
    .values({
      collectionId: input.collectionId,
      voiceId: input.voiceId,
      position: (maxPosition ?? -1) + 1,
    })
    .onConflictDoNothing()

  await database
    .update(collections)
    .set({ updatedAt: new Date() })
    .where(eq(collections.id, input.collectionId))
}

export async function removeVoiceFromCollection(input: {
  accountId: string
  collectionId: string
  voiceId: string
}): Promise<void> {
  await setVoiceInCollection({ ...input, included: false })
}

/** Add or remove many voices in one collection update. */
export async function setVoicesInCollection(input: {
  accountId: string
  collectionId: string
  voiceIds: string[]
  included: boolean
}): Promise<void> {
  const voiceIds = [...new Set(input.voiceIds.filter(Boolean))]
  if (voiceIds.length === 0) return

  const database = db()
  const [owned] = await database
    .select({ id: collections.id })
    .from(collections)
    .where(
      and(
        eq(collections.id, input.collectionId),
        eq(collections.accountId, input.accountId)
      )
    )
    .limit(1)
  if (!owned) throw new Error("collection not found")

  if (!input.included) {
    await database
      .delete(collectionVoices)
      .where(
        and(
          eq(collectionVoices.collectionId, input.collectionId),
          inArray(collectionVoices.voiceId, voiceIds)
        )
      )
    await database
      .update(collections)
      .set({ updatedAt: new Date() })
      .where(eq(collections.id, input.collectionId))
    return
  }

  const [{ maxPosition }] = await database
    .select({
      maxPosition: sql<number | null>`max(${collectionVoices.position})`,
    })
    .from(collectionVoices)
    .where(eq(collectionVoices.collectionId, input.collectionId))

  let nextPosition = (maxPosition ?? -1) + 1
  const rows = voiceIds.map((voiceId) => {
    const position = nextPosition
    nextPosition += 1
    return {
      collectionId: input.collectionId,
      voiceId,
      position,
    }
  })

  await database
    .insert(collectionVoices)
    .values(rows)
    .onConflictDoNothing()

  await database
    .update(collections)
    .set({ updatedAt: new Date() })
    .where(eq(collections.id, input.collectionId))
}
