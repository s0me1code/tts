import { eq, isNull, or } from "drizzle-orm"

import { affordabilityForVoice } from "@/lib/voice-affordability"

import { AZURE_MODEL, AZURE_MODEL_ID, AZURE_SPEAKERS } from "./azure-voices"
import {
  CHATTERBOX_MODEL,
  CHATTERBOX_MODEL_ID,
  CHATTERBOX_SPEAKERS,
} from "./chatterbox-voices"
import { GOOGLE_MODEL, GOOGLE_MODEL_ID, GOOGLE_SPEAKERS } from "./google-voices"
import { db } from "./index"
import {
  KOKORO_MODEL,
  KOKORO_MODEL_ID,
  KOKORO_SPEAKERS,
} from "./kokoro-voices"
import { PIPER_MODEL, PIPER_MODEL_ID, PIPER_SPEAKERS } from "./piper-voices"
import { POLLY_MODEL, POLLY_MODEL_ID, POLLY_SPEAKERS } from "./polly-voices"
import {
  QWEN_ALIGNER_MODEL,
  QWEN_MODEL,
  QWEN_SPEAKERS,
  QWEN_TTS_MODEL_ID,
} from "./qwen-voices"
import {
  models,
  tagGroups,
  tags,
  voiceTags,
  voices,
  type Visibility,
} from "./schema"
import type {
  VoiceCard,
  VoiceInstallInfo,
  VoiceSampleKind,
} from "./voice-types"
import { XTTS_MODEL, XTTS_MODEL_ID, XTTS_SPEAKERS } from "./xtts-voices"

export type { VoiceCard, VoiceInstallInfo, VoiceSampleKind }

const GENDER_GROUP = { id: "gender", name: "Gender" }
const LANGUAGE_GROUP = { id: "language", name: "Language" }
const DELIVERY_GROUP = { id: "delivery", name: "Delivery" }

type SpeakerRow = {
  engineVoiceId: string
  name: string
  language: string
  gender: "Female" | "Male"
  deliveryTag: "Local" | "Cloud" | "Non-commercial"
}

/** Upserts Kokoro-82M model, tags, and all official speakers. */
export async function seedKokoroCatalog(
  options: { force?: boolean } = {}
): Promise<void> {
  const database = db()

  if (!options.force) {
    const existing = await database
      .select({ id: voices.id })
      .from(voices)
      .where(eq(voices.modelId, KOKORO_MODEL_ID))
      .limit(1)
    if (existing.length > 0) return
  }

  await database
    .insert(models)
    .values({
      id: KOKORO_MODEL.id,
      name: KOKORO_MODEL.name,
      engine: KOKORO_MODEL.engine,
      sizeBytes: KOKORO_MODEL.sizeBytes,
      hardwareRequirements: KOKORO_MODEL.hardwareRequirements,
      downloadSource: KOKORO_MODEL.downloadSource,
    })
    .onConflictDoUpdate({
      target: models.id,
      set: {
        name: KOKORO_MODEL.name,
        engine: KOKORO_MODEL.engine,
        sizeBytes: KOKORO_MODEL.sizeBytes,
        hardwareRequirements: KOKORO_MODEL.hardwareRequirements,
        downloadSource: KOKORO_MODEL.downloadSource,
        updatedAt: new Date(),
      },
    })

  for (const group of [GENDER_GROUP, LANGUAGE_GROUP]) {
    await database
      .insert(tagGroups)
      .values(group)
      .onConflictDoUpdate({
        target: tagGroups.id,
        set: { name: group.name },
      })
  }

  const genderNames = [...new Set(KOKORO_SPEAKERS.map((s) => s.gender))]
  const languageNames = [...new Set(KOKORO_SPEAKERS.map((s) => s.language))]

  await database
    .insert(tags)
    .values([
      ...genderNames.map((name) => ({
        groupId: GENDER_GROUP.id,
        name,
      })),
      ...languageNames.map((name) => ({
        groupId: LANGUAGE_GROUP.id,
        name,
      })),
    ])
    .onConflictDoNothing()

  const allTags = await database.select().from(tags)
  const tagId = (groupId: string, name: string) => {
    const hit = allTags.find((t) => t.groupId === groupId && t.name === name)
    if (!hit) throw new Error(`missing tag ${groupId}/${name}`)
    return hit.id
  }

  for (const speaker of KOKORO_SPEAKERS) {
    const [voice] = await database
      .insert(voices)
      .values({
        name: speaker.name,
        modelId: KOKORO_MODEL_ID,
        engineVoiceId: speaker.engineVoiceId,
      })
      .onConflictDoUpdate({
        target: voices.engineVoiceId,
        set: {
          name: speaker.name,
          modelId: KOKORO_MODEL_ID,
          updatedAt: new Date(),
        },
      })
      .returning()

    if (!voice) throw new Error(`failed to upsert ${speaker.engineVoiceId}`)

    await database
      .insert(voiceTags)
      .values([
        {
          voiceId: voice.id,
          tagId: tagId(GENDER_GROUP.id, speaker.gender),
        },
        {
          voiceId: voice.id,
          tagId: tagId(LANGUAGE_GROUP.id, speaker.language),
        },
      ])
      .onConflictDoNothing()
  }
}

async function upsertCatalogModel(model: {
  id: string
  name: string
  engine: string
  sizeBytes: number
  hardwareRequirements: string
  downloadSource: string
}): Promise<void> {
  const database = db()
  await database
    .insert(models)
    .values({
      id: model.id,
      name: model.name,
      engine: model.engine,
      sizeBytes: model.sizeBytes,
      hardwareRequirements: model.hardwareRequirements,
      downloadSource: model.downloadSource,
    })
    .onConflictDoUpdate({
      target: models.id,
      set: {
        name: model.name,
        engine: model.engine,
        sizeBytes: model.sizeBytes,
        hardwareRequirements: model.hardwareRequirements,
        downloadSource: model.downloadSource,
        updatedAt: new Date(),
      },
    })
}

async function ensureTagGroupsAndNames(
  speakers: SpeakerRow[]
): Promise<(groupId: string, name: string) => string> {
  const database = db()
  for (const group of [GENDER_GROUP, LANGUAGE_GROUP, DELIVERY_GROUP]) {
    await database
      .insert(tagGroups)
      .values(group)
      .onConflictDoUpdate({
        target: tagGroups.id,
        set: { name: group.name },
      })
  }

  const genderNames = [...new Set(speakers.map((s) => s.gender))]
  const languageNames = [...new Set(speakers.map((s) => s.language))]
  const deliveryNames = [...new Set(speakers.map((s) => s.deliveryTag))]

  await database
    .insert(tags)
    .values([
      ...genderNames.map((name) => ({
        groupId: GENDER_GROUP.id,
        name,
      })),
      ...languageNames.map((name) => ({
        groupId: LANGUAGE_GROUP.id,
        name,
      })),
      ...deliveryNames.map((name) => ({
        groupId: DELIVERY_GROUP.id,
        name,
      })),
    ])
    .onConflictDoNothing()

  const allTags = await database.select().from(tags)
  return (groupId: string, name: string) => {
    const hit = allTags.find((t) => t.groupId === groupId && t.name === name)
    if (!hit) throw new Error(`missing tag ${groupId}/${name}`)
    return hit.id
  }
}

async function upsertSpeakersForModel(
  modelId: string,
  speakers: SpeakerRow[]
): Promise<void> {
  const database = db()
  const tagId = await ensureTagGroupsAndNames(speakers)

  for (const speaker of speakers) {
    const [voice] = await database
      .insert(voices)
      .values({
        name: speaker.name,
        modelId,
        engineVoiceId: speaker.engineVoiceId,
      })
      .onConflictDoUpdate({
        target: voices.engineVoiceId,
        set: {
          name: speaker.name,
          modelId,
          updatedAt: new Date(),
        },
      })
      .returning()

    if (!voice) throw new Error(`failed to upsert ${speaker.engineVoiceId}`)

    await database
      .insert(voiceTags)
      .values([
        {
          voiceId: voice.id,
          tagId: tagId(GENDER_GROUP.id, speaker.gender),
        },
        {
          voiceId: voice.id,
          tagId: tagId(LANGUAGE_GROUP.id, speaker.language),
        },
        {
          voiceId: voice.id,
          tagId: tagId(DELIVERY_GROUP.id, speaker.deliveryTag),
        },
      ])
      .onConflictDoNothing()
  }
}

async function seedModelSpeakers(
  model: {
    id: string
    name: string
    engine: string
    sizeBytes: number
    hardwareRequirements: string
    downloadSource: string
  },
  speakers: SpeakerRow[],
  options: { force?: boolean } = {},
  extraModels: Array<{
    id: string
    name: string
    engine: string
    sizeBytes: number
    hardwareRequirements: string
    downloadSource: string
  }> = []
): Promise<void> {
  const database = db()
  if (!options.force) {
    const existing = await database
      .select({ id: voices.id })
      .from(voices)
      .where(eq(voices.modelId, model.id))
      .limit(1)
    if (existing.length > 0) return
  }

  await upsertCatalogModel(model)
  for (const extra of extraModels) {
    await upsertCatalogModel(extra)
  }
  await upsertSpeakersForModel(model.id, speakers)
}

/** Upserts Qwen3 TTS + ForcedAligner models, tags, and all speaker×language voices. */
export async function seedQwenCatalog(
  options: { force?: boolean } = {}
): Promise<void> {
  const database = db()

  if (!options.force) {
    const existing = await database
      .select({ id: voices.id })
      .from(voices)
      .where(eq(voices.modelId, QWEN_TTS_MODEL_ID))
      .limit(1)
    if (existing.length > 0) return
  }

  await upsertCatalogModel(QWEN_MODEL)
  await upsertCatalogModel(QWEN_ALIGNER_MODEL)

  for (const group of [GENDER_GROUP, LANGUAGE_GROUP]) {
    await database
      .insert(tagGroups)
      .values(group)
      .onConflictDoUpdate({
        target: tagGroups.id,
        set: { name: group.name },
      })
  }

  const genderNames = [...new Set(QWEN_SPEAKERS.map((s) => s.gender))]
  const languageNames = [...new Set(QWEN_SPEAKERS.map((s) => s.language))]

  await database
    .insert(tags)
    .values([
      ...genderNames.map((name) => ({
        groupId: GENDER_GROUP.id,
        name,
      })),
      ...languageNames.map((name) => ({
        groupId: LANGUAGE_GROUP.id,
        name,
      })),
    ])
    .onConflictDoNothing()

  const allTags = await database.select().from(tags)
  const tagId = (groupId: string, name: string) => {
    const hit = allTags.find((t) => t.groupId === groupId && t.name === name)
    if (!hit) throw new Error(`missing tag ${groupId}/${name}`)
    return hit.id
  }

  for (const speaker of QWEN_SPEAKERS) {
    const [voice] = await database
      .insert(voices)
      .values({
        name: speaker.name,
        modelId: QWEN_TTS_MODEL_ID,
        engineVoiceId: speaker.engineVoiceId,
      })
      .onConflictDoUpdate({
        target: voices.engineVoiceId,
        set: {
          name: speaker.name,
          modelId: QWEN_TTS_MODEL_ID,
          updatedAt: new Date(),
        },
      })
      .returning()

    if (!voice) throw new Error(`failed to upsert ${speaker.engineVoiceId}`)

    await database
      .insert(voiceTags)
      .values([
        {
          voiceId: voice.id,
          tagId: tagId(GENDER_GROUP.id, speaker.gender),
        },
        {
          voiceId: voice.id,
          tagId: tagId(LANGUAGE_GROUP.id, speaker.language),
        },
      ])
      .onConflictDoNothing()
  }
}

export async function seedPiperCatalog(
  options: { force?: boolean } = {}
): Promise<void> {
  await seedModelSpeakers(
    PIPER_MODEL,
    PIPER_SPEAKERS.map((s) => ({ ...s, deliveryTag: "Local" as const })),
    options
  )
}

export async function seedChatterboxCatalog(
  options: { force?: boolean } = {}
): Promise<void> {
  // Always upsert speakers so curated display names stay in sync
  // (e.g. "Chatterbox (default)") even after the first seed.
  await upsertCatalogModel(CHATTERBOX_MODEL)
  await upsertSpeakersForModel(
    CHATTERBOX_MODEL.id,
    CHATTERBOX_SPEAKERS.map((s) => ({ ...s, deliveryTag: "Local" as const }))
  )
  if (options.force) {
    // force is a no-op beyond the upsert above; kept for API parity.
  }
}

export async function seedXttsCatalog(
  options: { force?: boolean } = {}
): Promise<void> {
  await seedModelSpeakers(
    XTTS_MODEL,
    XTTS_SPEAKERS.map((s) => ({
      ...s,
      deliveryTag: "Non-commercial" as const,
    })),
    options
  )
}

export async function seedAzureCatalog(
  options: { force?: boolean } = {}
): Promise<void> {
  await seedModelSpeakers(
    AZURE_MODEL,
    AZURE_SPEAKERS.map((s) => ({ ...s, deliveryTag: "Cloud" as const })),
    options
  )
}

export async function seedGoogleCatalog(
  options: { force?: boolean } = {}
): Promise<void> {
  await seedModelSpeakers(
    GOOGLE_MODEL,
    GOOGLE_SPEAKERS.map((s) => ({ ...s, deliveryTag: "Cloud" as const })),
    options
  )
}

export async function seedPollyCatalog(
  options: { force?: boolean } = {}
): Promise<void> {
  await seedModelSpeakers(
    POLLY_MODEL,
    POLLY_SPEAKERS.map((s) => ({ ...s, deliveryTag: "Cloud" as const })),
    options
  )
}

/** Seed every curated catalog (idempotent). */
export async function seedAllVoiceCatalogs(
  options: { force?: boolean } = {}
): Promise<void> {
  await seedKokoroCatalog(options)
  await seedQwenCatalog(options)
  await seedPiperCatalog(options)
  await seedChatterboxCatalog(options)
  await seedXttsCatalog(options)
  await seedAzureCatalog(options)
  await seedGoogleCatalog(options)
  await seedPollyCatalog(options)
}

function voiceVisibleToViewer(
  visibility: Visibility,
  accountId: string | null,
  viewerAccountId: string | null | undefined
): boolean {
  if (visibility === "public") return true
  if (!viewerAccountId || !accountId) return false
  return accountId === viewerAccountId
}

export async function listVoiceCards(
  viewerAccountId?: string | null
): Promise<VoiceCard[]> {
  const visibilityClause =
    viewerAccountId != null && viewerAccountId !== ""
      ? or(
          eq(voices.visibility, "public"),
          eq(voices.accountId, viewerAccountId),
          isNull(voices.accountId)
        )
      : or(eq(voices.visibility, "public"), isNull(voices.accountId))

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
    .innerJoin(models, eq(voices.modelId, models.id))
    .leftJoin(voiceTags, eq(voices.id, voiceTags.voiceId))
    .leftJoin(tags, eq(voiceTags.tagId, tags.id))
    .where(visibilityClause)
    .orderBy(voices.name)

  const byId = new Map<string, VoiceCard>()
  for (const row of rows) {
    if (
      !voiceVisibleToViewer(row.visibility, row.accountId, viewerAccountId)
    ) {
      continue
    }
    const current = byId.get(row.id)
    if (!current) {
      const afford = affordabilityForVoice({
        modelId: row.modelId,
        engine: row.engine,
      })
      const isCloned = row.accountId != null
      byId.set(row.id, {
        id: row.id,
        name: row.name,
        tags: row.tagName ? [row.tagName] : [],
        modelId: row.modelId,
        modelName: row.modelName,
        engine: row.engine,
        engineVoiceId: row.engineVoiceId,
        hasOriginalSample: Boolean(row.originalSampleKey),
        hasProcessedSample: Boolean(row.processedSampleKey),
        delivery: afford.delivery,
        freeTierNote: afford.freeTierNote,
        tryUrl: afford.tryUrl,
        visibility: row.visibility,
        isCloned,
        isMine: Boolean(
          viewerAccountId && row.accountId === viewerAccountId
        ),
      })
      continue
    }
    if (row.tagName && !current.tags.includes(row.tagName)) {
      current.tags.push(row.tagName)
    }
  }

  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export async function getVoiceSampleObjectKey(
  voiceId: string,
  kind: VoiceSampleKind,
  viewerAccountId?: string | null
): Promise<string | null> {
  const [row] = await db()
    .select({
      originalSampleKey: voices.originalSampleKey,
      processedSampleKey: voices.processedSampleKey,
      accountId: voices.accountId,
      visibility: voices.visibility,
    })
    .from(voices)
    .where(eq(voices.id, voiceId))
    .limit(1)

  if (!row) return null
  if (!voiceVisibleToViewer(row.visibility, row.accountId, viewerAccountId)) {
    return null
  }
  return kind === "original" ? row.originalSampleKey : row.processedSampleKey
}

export type CreateClonedVoiceInput = {
  accountId: string
  name: string
  engineVoiceId: string
  language: string
  visibility: Visibility
  gender?: "Female" | "Male"
  originalSampleKey: string
  processedSampleKey: string
}

export async function createClonedChatterboxVoice(
  input: CreateClonedVoiceInput
): Promise<{ id: string; engineVoiceId: string }> {
  await upsertCatalogModel(CHATTERBOX_MODEL)
  const tagId = await ensureTagGroupsAndNames([
    {
      engineVoiceId: input.engineVoiceId,
      name: input.name,
      language: input.language,
      gender: input.gender ?? "Female",
      deliveryTag: "Local",
    },
  ])

  const [voice] = await db()
    .insert(voices)
    .values({
      name: input.name,
      modelId: CHATTERBOX_MODEL_ID,
      engineVoiceId: input.engineVoiceId,
      accountId: input.accountId,
      visibility: input.visibility,
      originalSampleKey: input.originalSampleKey,
      processedSampleKey: input.processedSampleKey,
    })
    .returning({ id: voices.id, engineVoiceId: voices.engineVoiceId })

  if (!voice) throw new Error("failed to create cloned voice")

  const tagRows = [
    {
      voiceId: voice.id,
      tagId: tagId(LANGUAGE_GROUP.id, input.language),
    },
    {
      voiceId: voice.id,
      tagId: tagId(DELIVERY_GROUP.id, "Local"),
    },
  ]
  if (input.gender) {
    tagRows.push({
      voiceId: voice.id,
      tagId: tagId(GENDER_GROUP.id, input.gender),
    })
  }
  await db().insert(voiceTags).values(tagRows).onConflictDoNothing()

  return voice
}

export async function setVoiceSampleKeys(
  engineVoiceId: string,
  keys: { originalSampleKey?: string; processedSampleKey?: string }
): Promise<void> {
  const patch: {
    originalSampleKey?: string
    processedSampleKey?: string
    updatedAt: Date
  } = { updatedAt: new Date() }
  if (keys.originalSampleKey !== undefined) {
    patch.originalSampleKey = keys.originalSampleKey
  }
  if (keys.processedSampleKey !== undefined) {
    patch.processedSampleKey = keys.processedSampleKey
  }
  const updated = await db()
    .update(voices)
    .set(patch)
    .where(eq(voices.engineVoiceId, engineVoiceId))
    .returning({ id: voices.id })
  if (updated.length === 0) {
    throw new Error(`unknown voice engine_voice_id: ${engineVoiceId}`)
  }
}

export async function setVoiceProcessedSampleKey(
  engineVoiceId: string,
  objectKey: string
): Promise<void> {
  const updated = await db()
    .update(voices)
    .set({
      processedSampleKey: objectKey,
      updatedAt: new Date(),
    })
    .where(eq(voices.engineVoiceId, engineVoiceId))
    .returning({ id: voices.id })

  if (updated.length === 0) {
    throw new Error(`unknown voice engine_voice_id: ${engineVoiceId}`)
  }
}

export async function getVoiceInstallInfo(
  voiceId: string
): Promise<VoiceInstallInfo | null> {
  const [row] = await db()
    .select({
      id: voices.id,
      name: voices.name,
      modelId: voices.modelId,
      modelName: models.name,
      engineVoiceId: voices.engineVoiceId,
      sizeBytes: models.sizeBytes,
      hardwareRequirements: models.hardwareRequirements,
    })
    .from(voices)
    .innerJoin(models, eq(voices.modelId, models.id))
    .where(eq(voices.id, voiceId))
    .limit(1)

  return row ?? null
}

export async function listVoiceInstallInfo(): Promise<VoiceInstallInfo[]> {
  return db()
    .select({
      id: voices.id,
      name: voices.name,
      modelId: voices.modelId,
      modelName: models.name,
      engineVoiceId: voices.engineVoiceId,
      sizeBytes: models.sizeBytes,
      hardwareRequirements: models.hardwareRequirements,
    })
    .from(voices)
    .innerJoin(models, eq(voices.modelId, models.id))
}

export async function getModelById(modelId: string) {
  const [row] = await db()
    .select()
    .from(models)
    .where(eq(models.id, modelId))
    .limit(1)
  return row ?? null
}

export type CatalogModel = {
  id: string
  name: string
  engine: string
  sizeBytes: number
  hardwareRequirements: string
  downloadSource: string
}

export async function listCatalogModels(): Promise<CatalogModel[]> {
  const rows = await db()
    .select({
      id: models.id,
      name: models.name,
      engine: models.engine,
      sizeBytes: models.sizeBytes,
      hardwareRequirements: models.hardwareRequirements,
      downloadSource: models.downloadSource,
    })
    .from(models)
    .orderBy(models.name)
  return rows
}

export async function getVoiceByEngineVoiceId(engineVoiceId: string) {
  const [row] = await db()
    .select()
    .from(voices)
    .where(eq(voices.engineVoiceId, engineVoiceId))
    .limit(1)
  return row ?? null
}

/** Used by seed helpers when looking up a single tag. */
export async function findTag(groupId: string, name: string) {
  const [row] = await db()
    .select()
    .from(tags)
    .where(and(eq(tags.groupId, groupId), eq(tags.name, name)))
    .limit(1)
  return row ?? null
}
