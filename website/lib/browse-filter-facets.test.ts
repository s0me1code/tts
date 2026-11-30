import { describe, expect, it } from "vitest"

import type { VoiceCard } from "@/db/voice-types"

import {
  buildBrowseFilterFacets,
  collectEnginesFromVoices,
  collectLanguagesFromVoices,
  engineLabel,
} from "./browse-filter-facets"
import {
  groupByEngine,
  groupPlaylists,
  groupProcessedItems,
  groupVoices,
} from "./browse-group-by"

function voice(partial: Partial<VoiceCard> & Pick<VoiceCard, "id" | "name">): VoiceCard {
  return {
    tags: [],
    modelId: "m",
    modelName: "M",
    engine: "kokoro",
    engineVoiceId: "ev",
    hasOriginalSample: false,
    hasProcessedSample: false,
    delivery: "local",
    freeTierNote: null,
    tryUrl: null,
    visibility: "public",
    isCloned: false,
    isMine: false,
    ...partial,
  }
}

describe("browse-filter-facets", () => {
  it("collects languages excluding gender and delivery tags", () => {
    const languages = collectLanguagesFromVoices([
      voice({
        id: "1",
        name: "A",
        tags: ["Female", "English", "Local"],
      }),
      voice({
        id: "2",
        name: "B",
        tags: ["Male", "Japanese", "Cloud"],
      }),
    ])
    expect(languages).toEqual(["English", "Japanese"])
  })

  it("collects unique engines", () => {
    expect(
      collectEnginesFromVoices([
        voice({ id: "1", name: "A", engine: "kokoro" }),
        voice({ id: "2", name: "B", engine: "piper" }),
        voice({ id: "3", name: "C", engine: "kokoro" }),
      ])
    ).toEqual(["kokoro", "piper"])
  })

  it("formats engine labels", () => {
    expect(engineLabel("qwen3-aligner")).toBe("Qwen3 Aligner")
  })

  it("builds shared facets from voices and models", () => {
    const facets = buildBrowseFilterFacets({
      voices: [
        voice({
          id: "v1",
          name: "Ada",
          tags: ["Female", "English"],
          engine: "kokoro",
        }),
      ],
      models: [
        {
          id: "kokoro-82m",
          name: "Kokoro 82M",
          engine: "kokoro",
          sizeBytes: 1,
          hardwareRequirements: "",
          downloadSource: "",
        },
      ],
      sources: [{ id: "s1", name: "Site" } as never],
    })
    expect(facets.voices).toEqual([{ id: "v1", name: "Ada" }])
    expect(facets.models[0]?.id).toBe("kokoro-82m")
    expect(facets.engines).toContain("kokoro")
    expect(facets.languages).toEqual(["English"])
  })
})

describe("browse-group-by", () => {
  it("groups voices by engine", () => {
    const groups = groupVoices(
      [
        voice({ id: "1", name: "A", engine: "kokoro" }),
        voice({ id: "2", name: "B", engine: "piper" }),
        voice({ id: "3", name: "C", engine: "kokoro" }),
      ],
      "engine"
    )
    expect(groups.map((g) => [g.key, g.items.length])).toEqual([
      ["kokoro", 2],
      ["piper", 1],
    ])
  })

  it("groups models by engine", () => {
    const groups = groupByEngine(
      [
        { id: "a", engine: "kokoro" },
        { id: "b", engine: "kokoro" },
      ],
      "engine"
    )
    expect(groups).toHaveLength(1)
    expect(groups[0]?.items).toHaveLength(2)
  })

  it("groups processed items by kind", () => {
    const groups = groupProcessedItems(
      [
        {
          voiceId: "v",
          modelId: "m",
          sourceId: "s",
          finishedAt: "2026-01-01T00:00:00Z",
          chapter: 1,
        },
        {
          voiceId: "v",
          modelId: "m",
          sourceId: null,
          finishedAt: null,
          chapter: null,
        },
      ],
      "kind",
      {
        voiceName: () => "V",
        modelName: () => "M",
        sourceName: () => "S",
      }
    )
    expect(groups.map((g) => g.key).sort()).toEqual(["chaptered", "free-text"])
  })

  it("groups playlists by tracks", () => {
    const groups = groupPlaylists(
      [{ trackCount: 0 }, { trackCount: 2 }, { trackCount: 0 }],
      "tracks"
    )
    expect(groups.find((g) => g.key === "empty")?.items).toHaveLength(2)
    expect(groups.find((g) => g.key === "has-tracks")?.items).toHaveLength(1)
  })
})
