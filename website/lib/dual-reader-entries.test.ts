import { describe, expect, it } from "vitest"

import type { HelperProcessedItem } from "@/lib/helper"

import { buildDualEntries } from "./dual-reader-entries"

function item(
  overrides: Partial<HelperProcessedItem> & Pick<HelperProcessedItem, "id">
): HelperProcessedItem {
  return {
    text: "hello",
    voiceId: "v1",
    modelId: "kokoro",
    audioPath: "/a.wav",
    timelinePath: null,
    finishedAt: "2026-01-01T00:00:00.000Z",
    wordCount: 1,
    durationSeconds: 1,
    computeBackend: null,
    deviceName: null,
    sourceId: "src",
    savedPickId: "pick",
    chapter: 1,
    ...overrides,
  }
}

describe("buildDualEntries", () => {
  it("pairs mono L1+L2 runs with the same pick and chapter", () => {
    const entries = buildDualEntries([
      item({
        id: "l1",
        voiceId: "v1",
        finishedAt: "2026-01-01T00:00:00.000Z",
      }),
      item({
        id: "l2",
        voiceId: "v2",
        finishedAt: "2026-01-01T00:01:00.000Z",
      }),
      item({ id: "solo", voiceId: "v1", chapter: 2 }),
    ])
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({
      kind: "pair",
      primary: { id: "l1" },
      secondary: { id: "l2" },
    })
  })

  it("ignores runs without a pick+chapter pair mate", () => {
    const entries = buildDualEntries([
      item({ id: "solo", voiceId: "v1", chapter: 1 }),
      item({ id: "no-pick", savedPickId: null, voiceId: "v2" }),
    ])
    expect(entries).toHaveLength(0)
  })
})
