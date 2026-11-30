import { config } from "dotenv"
import { eq } from "drizzle-orm"
import { resolve } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"

import { AZURE_MODEL_ID, AZURE_SPEAKERS } from "./azure-voices"
import { db } from "./index"
import { KOKORO_MODEL_ID, KOKORO_SPEAKERS } from "./kokoro-voices"
import { PIPER_MODEL_ID, PIPER_SPEAKERS } from "./piper-voices"
import {
  QWEN_ALIGNER_MODEL_ID,
  QWEN_SPEAKERS,
  QWEN_TTS_MODEL_ID,
} from "./qwen-voices"
import { models, voices } from "./schema"
import {
  getVoiceInstallInfo,
  getVoiceSampleObjectKey,
  listVoiceCards,
  seedAzureCatalog,
  seedKokoroCatalog,
  seedPiperCatalog,
  seedQwenCatalog,
  setVoiceProcessedSampleKey,
} from "./voices"
import { kokoroProcessedSampleKey } from "./kokoro-voices"

config({ path: resolve(import.meta.dirname, "../../.env") })
config({ path: resolve(import.meta.dirname, "../.env.local"), override: true })

describe("Kokoro catalog against hosted Postgres", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is required for voice tests")
    }
    await seedKokoroCatalog({ force: true })
  }, 120_000)

  it("seeds model kokoro-82m with size and hardware requirements", async () => {
    const [row] = await db()
      .select()
      .from(models)
      .where(eq(models.id, KOKORO_MODEL_ID))
      .limit(1)

    expect(row).toBeTruthy()
    expect(row!.name).toBe("Kokoro 82M")
    expect(row!.engine).toBe("kokoro")
    expect(row!.sizeBytes).toBeGreaterThan(0)
    expect(row!.hardwareRequirements.length).toBeGreaterThan(0)
  })

  it("seeds every official Kokoro speaker on kokoro-82m with engine_voice_id", async () => {
    const rows = await db()
      .select()
      .from(voices)
      .where(eq(voices.modelId, KOKORO_MODEL_ID))

    expect(rows.length).toBe(KOKORO_SPEAKERS.length)
    for (const speaker of KOKORO_SPEAKERS) {
      const hit = rows.find((r) => r.engineVoiceId === speaker.engineVoiceId)
      expect(hit, speaker.engineVoiceId).toBeTruthy()
      expect(hit!.modelId).toBe(KOKORO_MODEL_ID)
      expect(hit!.engineVoiceId.length).toBeGreaterThan(0)
    }
  })

  it("lists cards with name, tags, and linked model", async () => {
    const cards = await listVoiceCards()
    expect(cards.length).toBeGreaterThanOrEqual(KOKORO_SPEAKERS.length)

    const heart = cards.find((c) => c.engineVoiceId === "af_heart")
    expect(heart).toBeTruthy()
    expect(heart!.name).toBe("Heart")
    expect(heart!.modelId).toBe(KOKORO_MODEL_ID)
    expect(heart!.modelName).toBe("Kokoro 82M")
    expect(heart!.tags).toEqual(
      expect.arrayContaining(["Female", "American English"])
    )
  })

  it("returns model size and hardware requirements for install prompt", async () => {
    const [voice] = await db()
      .select()
      .from(voices)
      .where(eq(voices.engineVoiceId, "af_heart"))
      .limit(1)

    expect(voice).toBeTruthy()
    const info = await getVoiceInstallInfo(voice!.id)
    expect(info).toBeTruthy()
    expect(info!.modelId).toBe(KOKORO_MODEL_ID)
    expect(info!.sizeBytes).toBeGreaterThan(0)
    expect(info!.hardwareRequirements.length).toBeGreaterThan(0)
  })

  it("keeps original sample null for Kokoro and accepts processed key", async () => {
    const key = kokoroProcessedSampleKey("af_heart")
    await setVoiceProcessedSampleKey("af_heart", key)

    const [voice] = await db()
      .select()
      .from(voices)
      .where(eq(voices.engineVoiceId, "af_heart"))
      .limit(1)

    expect(voice).toBeTruthy()
    expect(voice!.originalSampleKey).toBeNull()
    expect(voice!.processedSampleKey).toBe(key)

    const original = await getVoiceSampleObjectKey(voice!.id, "original")
    const processed = await getVoiceSampleObjectKey(voice!.id, "processed")
    expect(original).toBeNull()
    expect(processed).toBe(key)

    const cards = await listVoiceCards()
    const heart = cards.find((c) => c.engineVoiceId === "af_heart")
    expect(heart!.hasOriginalSample).toBe(false)
    expect(heart!.hasProcessedSample).toBe(true)
  })
})

describe("Qwen catalog against hosted Postgres", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is required for voice tests")
    }
    await seedQwenCatalog({ force: true })
  }, 120_000)

  it("seeds Qwen TTS and ForcedAligner model rows", async () => {
    const tts = await db()
      .select()
      .from(models)
      .where(eq(models.id, QWEN_TTS_MODEL_ID))
      .limit(1)
    const aligner = await db()
      .select()
      .from(models)
      .where(eq(models.id, QWEN_ALIGNER_MODEL_ID))
      .limit(1)
    expect(tts[0]?.engine).toBe("qwen3")
    expect(aligner[0]?.engine).toBe("qwen3-aligner")
  })

  it("seeds every speaker×language voice on qwen3-tts-0.6b", async () => {
    const rows = await db()
      .select()
      .from(voices)
      .where(eq(voices.modelId, QWEN_TTS_MODEL_ID))
    expect(rows.length).toBe(QWEN_SPEAKERS.length)
    const aidenDe = rows.find((r) => r.engineVoiceId === "de_Aiden")
    expect(aidenDe).toBeTruthy()
    expect(aidenDe!.name).toContain("Aiden")
  })
})

describe("Piper and Azure catalogs against hosted Postgres", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is required for voice tests")
    }
    await seedPiperCatalog({ force: true })
    await seedAzureCatalog({ force: true })
  }, 120_000)

  it("seeds Piper German voices with local affordability on cards", async () => {
    const rows = await db()
      .select()
      .from(voices)
      .where(eq(voices.modelId, PIPER_MODEL_ID))
    expect(rows.length).toBe(PIPER_SPEAKERS.length)
    const cards = await listVoiceCards()
    const thorsten = cards.find(
      (c) => c.engineVoiceId === "de_DE-thorsten-medium"
    )
    expect(thorsten?.delivery).toBe("local")
    expect(thorsten?.engine).toBe("piper")
  })

  it("seeds Azure German neural voices as cloud delivery", async () => {
    const rows = await db()
      .select()
      .from(voices)
      .where(eq(voices.modelId, AZURE_MODEL_ID))
    expect(rows.length).toBe(AZURE_SPEAKERS.length)
    const cards = await listVoiceCards()
    const katja = cards.find((c) => c.engineVoiceId === "de-DE-KatjaNeural")
    expect(katja?.delivery).toBe("cloud")
    expect(katja?.freeTierNote).toMatch(/0\.5M/)
  })
})
