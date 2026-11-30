"use server"

import { revalidatePath } from "next/cache"

import {
  chatterboxLanguageTag,
  chatterboxOriginalSampleKey,
  chatterboxProcessedSampleKey,
} from "@/db/chatterbox-voices"
import type { Visibility } from "@/db/schema"
import { createClonedChatterboxVoice } from "@/db/voices"
import { requireAccount } from "@/lib/auth"
import { r2Configured, r2PutObject } from "@/lib/r2"

export type SaveClonedVoiceResult =
  | { ok: true; voiceId: string; engineVoiceId: string }
  | { ok: false; error: string }

export async function saveClonedVoiceAction(
  formData: FormData
): Promise<SaveClonedVoiceResult> {
  const account = await requireAccount()
  if (!r2Configured()) {
    return { ok: false, error: "R2 is not configured on the website" }
  }

  const name = String(formData.get("name") ?? "").trim()
  const engineVoiceId = String(formData.get("engineVoiceId") ?? "").trim()
  const languageCode = String(formData.get("language") ?? "").trim().toLowerCase()
  const visibilityRaw = String(formData.get("visibility") ?? "private")
  const visibility = (
    visibilityRaw === "public" ? "public" : "private"
  ) as Visibility
  const ref = formData.get("ref")
  const sample = formData.get("sample")

  if (!name) return { ok: false, error: "name is required" }
  if (!engineVoiceId.startsWith("cb_")) {
    return { ok: false, error: "invalid clone engine voice id" }
  }
  if (languageCode !== "de" && languageCode !== "en") {
    return { ok: false, error: "language must be de or en" }
  }
  if (!(ref instanceof File) || ref.size === 0) {
    return { ok: false, error: "reference audio is required" }
  }
  if (!(sample instanceof File) || sample.size === 0) {
    return { ok: false, error: "sample audio is required" }
  }

  const originalKey = chatterboxOriginalSampleKey(engineVoiceId)
  const processedKey = chatterboxProcessedSampleKey(engineVoiceId).replace(
    /\.mp3$/i,
    ".wav"
  )

  try {
    await r2PutObject(
      originalKey,
      Buffer.from(await ref.arrayBuffer()),
      ref.type || "audio/wav"
    )
    await r2PutObject(
      processedKey,
      Buffer.from(await sample.arrayBuffer()),
      sample.type || "audio/wav"
    )
    const voice = await createClonedChatterboxVoice({
      accountId: account.id,
      name,
      engineVoiceId,
      language: chatterboxLanguageTag(languageCode),
      visibility,
      originalSampleKey: originalKey,
      processedSampleKey: processedKey,
    })
    revalidatePath("/")
    revalidatePath("/clone")
    revalidatePath("/kitchen")
    return {
      ok: true,
      voiceId: voice.id,
      engineVoiceId: voice.engineVoiceId,
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "failed to save cloned voice",
    }
  }
}
