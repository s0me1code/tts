import {
  DELIVERY_FILTER_OPTIONS,
  type VoiceDelivery,
} from "@/lib/voice-affordability"
import type { VoiceCard } from "@/db/voice-types"
import type { CatalogModel } from "@/db/voices"
import type { ContentSource } from "@/lib/sources"

const GENDER_TAGS = ["Female", "Male"] as const
const DELIVERY_TAG_NAMES = new Set(["Local", "Cloud", "Non-commercial"])

export type FacetModel = {
  id: string
  name: string
  engine: string
}

export type FacetVoice = {
  id: string
  name: string
}

export type FacetSource = {
  id: string
  name: string
}

export type BrowseFilterFacets = {
  genders: string[]
  languages: string[]
  engines: string[]
  deliveries: VoiceDelivery[]
  models: FacetModel[]
  voices: FacetVoice[]
  sources: FacetSource[]
}

export function collectLanguagesFromVoices(voices: VoiceCard[]): string[] {
  const set = new Set<string>()
  for (const voice of voices) {
    for (const tag of voice.tags) {
      if (
        !GENDER_TAGS.includes(tag as (typeof GENDER_TAGS)[number]) &&
        !DELIVERY_TAG_NAMES.has(tag)
      ) {
        set.add(tag)
      }
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b))
}

export function collectEnginesFromVoices(voices: VoiceCard[]): string[] {
  const set = new Set<string>()
  for (const voice of voices) {
    if (voice.engine) set.add(voice.engine)
  }
  return [...set].sort((a, b) => a.localeCompare(b))
}

export function collectEnginesFromModels(models: CatalogModel[]): string[] {
  const set = new Set<string>()
  for (const model of models) {
    if (model.engine) set.add(model.engine)
  }
  return [...set].sort((a, b) => a.localeCompare(b))
}

/** kokoro → Kokoro, qwen3-aligner → Qwen3 Aligner */
export function engineLabel(engine: string): string {
  return engine
    .split("-")
    .map((part) =>
      part.length === 0 ? part : part[0]!.toUpperCase() + part.slice(1)
    )
    .join(" ")
}

export function buildBrowseFilterFacets(input: {
  voices: VoiceCard[]
  models: CatalogModel[]
  sources?: ContentSource[]
}): BrowseFilterFacets {
  const voiceEngines = collectEnginesFromVoices(input.voices)
  const modelEngines = collectEnginesFromModels(input.models)
  const engines = [
    ...new Set([...voiceEngines, ...modelEngines]),
  ].sort((a, b) => a.localeCompare(b))

  return {
    genders: [...GENDER_TAGS],
    languages: collectLanguagesFromVoices(input.voices),
    engines,
    deliveries: [...DELIVERY_FILTER_OPTIONS],
    models: input.models.map((m) => ({
      id: m.id,
      name: m.name,
      engine: m.engine,
    })),
    voices: input.voices.map((v) => ({ id: v.id, name: v.name })),
    sources: (input.sources ?? []).map((s) => ({ id: s.id, name: s.name })),
  }
}

export { GENDER_TAGS }
