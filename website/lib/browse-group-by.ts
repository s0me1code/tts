import { DELIVERY_LABELS, type VoiceDelivery } from "@/lib/voice-affordability"
import { engineLabel } from "@/lib/browse-filter-facets"
import type { VoiceCard } from "@/db/voice-types"
import { dateBucket } from "@/lib/processed-title"

export type BrowseGroup<T> = {
  key: string
  label: string
  items: T[]
}

export type VoiceGroupBy =
  | "gender"
  | "language"
  | "engine"
  | "delivery"
  | "none"

export type ModelGroupBy = "engine" | "none"

export type ProcessedGroupBy =
  | "voice"
  | "model"
  | "source"
  | "date"
  | "kind"
  | "none"

export type PlaylistGroupBy = "tracks" | "none"

function pushGroup<T>(
  map: Map<string, BrowseGroup<T>>,
  key: string,
  label: string,
  item: T
) {
  const existing = map.get(key)
  if (existing) {
    existing.items.push(item)
    return
  }
  map.set(key, { key, label, items: [item] })
}

function voiceGender(voice: VoiceCard): string {
  return voice.tags.find((t) => t === "Female" || t === "Male") ?? "Unknown"
}

function voiceLanguage(voice: VoiceCard): string {
  const gender = new Set(["Female", "Male"])
  const delivery = new Set(["Local", "Cloud", "Non-commercial"])
  return (
    voice.tags.find((t) => !gender.has(t) && !delivery.has(t)) ?? "Unknown"
  )
}

export function groupVoices(
  voices: VoiceCard[],
  groupBy: VoiceGroupBy
): BrowseGroup<VoiceCard>[] {
  if (groupBy === "none") {
    return [{ key: "all", label: "All", items: voices }]
  }
  const map = new Map<string, BrowseGroup<VoiceCard>>()
  for (const voice of voices) {
    if (groupBy === "gender") {
      const label = voiceGender(voice)
      pushGroup(map, label.toLowerCase(), label, voice)
    } else if (groupBy === "language") {
      const label = voiceLanguage(voice)
      pushGroup(map, label.toLowerCase(), label, voice)
    } else if (groupBy === "engine") {
      pushGroup(
        map,
        voice.engine || "unknown",
        engineLabel(voice.engine || "unknown"),
        voice
      )
    } else {
      const delivery = voice.delivery as VoiceDelivery
      pushGroup(
        map,
        delivery,
        DELIVERY_LABELS[delivery] ?? delivery,
        voice
      )
    }
  }
  return [...map.values()].sort((a, b) => a.label.localeCompare(b.label))
}

export function groupByEngine<T extends { engine: string }>(
  items: T[],
  groupBy: ModelGroupBy
): BrowseGroup<T>[] {
  if (groupBy === "none") {
    return [{ key: "all", label: "All", items }]
  }
  const map = new Map<string, BrowseGroup<T>>()
  for (const item of items) {
    pushGroup(
      map,
      item.engine || "unknown",
      engineLabel(item.engine || "unknown"),
      item
    )
  }
  return [...map.values()].sort((a, b) => a.label.localeCompare(b.label))
}

export function groupProcessedItems<
  T extends {
    voiceId: string
    modelId: string
    sourceId: string | null
    finishedAt: string | null
    chapter: number | null
  },
>(
  items: T[],
  groupBy: ProcessedGroupBy,
  labels: {
    voiceName: (id: string) => string
    modelName: (id: string) => string
    sourceName: (id: string | null) => string
  }
): BrowseGroup<T>[] {
  if (groupBy === "none") {
    return [{ key: "all", label: "All", items }]
  }
  const map = new Map<string, BrowseGroup<T>>()
  for (const item of items) {
    if (groupBy === "voice") {
      const label = labels.voiceName(item.voiceId)
      pushGroup(map, item.voiceId, label, item)
    } else if (groupBy === "model") {
      const label = labels.modelName(item.modelId)
      pushGroup(map, item.modelId, label, item)
    } else if (groupBy === "source") {
      if (!item.sourceId) {
        pushGroup(map, "free-text", "Free text", item)
      } else {
        pushGroup(
          map,
          item.sourceId,
          labels.sourceName(item.sourceId),
          item
        )
      }
    } else if (groupBy === "date") {
      const bucket = dateBucket(item.finishedAt)
      const label =
        bucket === "today"
          ? "Today"
          : bucket === "week"
            ? "This week"
            : bucket === "unknown"
              ? "Unknown"
              : "Older"
      pushGroup(map, bucket, label, item)
    } else {
      const kind = item.chapter != null ? "chaptered" : "free-text"
      pushGroup(
        map,
        kind,
        kind === "chaptered" ? "Chaptered" : "Free text",
        item
      )
    }
  }
  return [...map.values()].sort((a, b) => a.label.localeCompare(b.label))
}

export function groupPlaylists<T extends { trackCount: number }>(
  items: T[],
  groupBy: PlaylistGroupBy
): BrowseGroup<T>[] {
  if (groupBy === "none") {
    return [{ key: "all", label: "All", items }]
  }
  const map = new Map<string, BrowseGroup<T>>()
  for (const item of items) {
    if (item.trackCount > 0) {
      pushGroup(map, "has-tracks", "Has tracks", item)
    } else {
      pushGroup(map, "empty", "Empty", item)
    }
  }
  return [...map.values()].sort((a, b) => a.label.localeCompare(b.label))
}
