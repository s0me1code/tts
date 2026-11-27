import { and, eq } from "drizzle-orm"

import { db } from "./index"
import {
  KOKORO_MODEL,
  KOKORO_MODEL_ID,
  KOKORO_SPEAKERS,
} from "./kokoro-voices"
import {
  QWEN_ALIGNER_MODEL,
  QWEN_MODEL,
  QWEN_SPEAKERS,
  QWEN_TTS_MODEL_ID,
} from "./qwen-voices"
import { models, tagGroups, tags, voiceTags, voices } from "./schema"
import type {
  VoiceCard,
  VoiceInstallInfo,
  VoiceSampleKind,
} from "./voice-types"

export type { VoiceCard, VoiceInstallInfo, VoiceSampleKind }

const GENDER_GROUP = { id: "gender", name: "Gender" }
const LANGUAGE_GROUP = { id: "language", name: "Language" }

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

export async function listVoiceCards(): Promise<VoiceCard[]> {
  const rows = await db()
    .select({
      id: voices.id,
      name: voices.name,
      modelId: voices.modelId,
      modelName: models.name,
      engineVoiceId: voices.engineVoiceId,
      originalSampleKey: voices.originalSampleKey,
      processedSampleKey: voices.processedSampleKey,
      tagName: tags.name,
    })
    .from(voices)
    .innerJoin(models, eq(voices.modelId, models.id))
    .leftJoin(voiceTags, eq(voices.id, voiceTags.voiceId))
    .leftJoin(tags, eq(voiceTags.tagId, tags.id))
    .orderBy(voices.name)

  const byId = new Map<string, VoiceCard>()
  for (const row of rows) {
    const current = byId.get(row.id)
    if (!current) {
      byId.set(row.id, {
        id: row.id,
        name: row.name,
        tags: row.tagName ? [row.tagName] : [],
        modelId: row.modelId,
        modelName: row.modelName,
        engineVoiceId: row.engineVoiceId,
        hasOriginalSample: Boolean(row.originalSampleKey),
        hasProcessedSample: Boolean(row.processedSampleKey),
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
  kind: VoiceSampleKind
): Promise<string | null> {
  const [row] = await db()
    .select({
      originalSampleKey: voices.originalSampleKey,
      processedSampleKey: voices.processedSampleKey,
    })
    .from(voices)
    .where(eq(voices.id, voiceId))
    .limit(1)

  if (!row) return null
  return kind === "original" ? row.originalSampleKey : row.processedSampleKey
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
