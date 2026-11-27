import type { VoiceCard } from "@/db/voice-types"

/**
 * Round-robin: chapter index 0 → voices[0], 1 → voices[1], …
 * Same chapter never assigned to two voices.
 */
export function voiceForChapterIndex(
  voices: readonly VoiceCard[],
  chapterIndex: number
): VoiceCard | null {
  if (voices.length === 0) return null
  const i = Math.max(0, Math.trunc(chapterIndex))
  return voices[i % voices.length] ?? null
}

/** Group jobs by voice_id, preserving first-seen voice order. */
export function groupJobsByVoiceId<T extends { voiceId: string }>(
  jobs: readonly T[]
): { voiceId: string; jobs: T[] }[] {
  const order: string[] = []
  const map = new Map<string, T[]>()
  for (const job of jobs) {
    const list = map.get(job.voiceId)
    if (!list) {
      order.push(job.voiceId)
      map.set(job.voiceId, [job])
    } else {
      list.push(job)
    }
  }
  return order.map((voiceId) => ({
    voiceId,
    jobs: map.get(voiceId) ?? [],
  }))
}
