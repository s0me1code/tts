import { describe, expect, it } from "vitest"

import {
  advanceSegment,
  buildDualSegments,
  paragraphCharRanges,
  paragraphMarkView,
  partIndexAtChar,
  partsForDual,
  partsFromParagraphMarks,
  seekToPartSide,
  seekVirtual,
  segmentFinished,
  segmentIndexAtLocalTime,
  softSentenceRange,
  virtualDuration,
  virtualTime,
} from "./dual-playback"
import type { Timeline } from "./timeline"

const primaryParts = [
  { start: 0, end: 1 },
  { start: 1, end: 3 },
]
const secondaryParts = [
  { start: 0, end: 2 },
  { start: 2, end: 5 },
]

describe("buildDualSegments", () => {
  it("interleaves primary then secondary per part", () => {
    const segments = buildDualSegments(primaryParts, secondaryParts)
    expect(segments.map((s) => [s.side, s.part, s.start, s.end])).toEqual([
      ["primary", 0, 0, 1],
      ["secondary", 0, 0, 2],
      ["primary", 1, 1, 3],
      ["secondary", 1, 2, 5],
    ])
  })

  it("uses the shorter part count", () => {
    const segments = buildDualSegments(primaryParts, [{ start: 0, end: 1 }])
    expect(segments).toHaveLength(2)
    expect(segments[0]?.side).toBe("primary")
    expect(segments[1]?.side).toBe("secondary")
  })
})

describe("advanceSegment / seekToPartSide", () => {
  const segments = buildDualSegments(primaryParts, secondaryParts)

  it("advances to the next segment and ends after the last", () => {
    expect(advanceSegment(segments, 0)).toBe(1)
    expect(advanceSegment(segments, 3)).toBeNull()
  })

  it("seeks to a part on a given side", () => {
    expect(seekToPartSide(segments, 1, "secondary")).toBe(3)
    expect(seekToPartSide(segments, 0, "primary")).toBe(0)
  })
})

describe("virtual time mapping", () => {
  const segments = buildDualSegments(primaryParts, secondaryParts)

  it("sums segment lengths for duration", () => {
    expect(virtualDuration(segments)).toBe(8)
  })

  it("maps local progress into virtual time", () => {
    expect(virtualTime(segments, 0, 0.5)).toBe(0.5)
    expect(virtualTime(segments, 1, 1)).toBe(1 + 1)
    expect(virtualTime(segments, 2, 2)).toBe(1 + 2 + 1)
  })

  it("maps virtual seek back to segment + local time", () => {
    expect(seekVirtual(segments, 0)).toEqual({
      segmentIndex: 0,
      localTime: 0,
    })
    expect(seekVirtual(segments, 1.5)).toEqual({
      segmentIndex: 1,
      localTime: 0.5,
    })
    expect(seekVirtual(segments, 4)).toEqual({
      segmentIndex: 2,
      localTime: 2,
    })
  })
})

describe("paragraph parts from mono timeline", () => {
  const text = "Hello world\n\nSecond para"
  const timeline: Timeline = {
    granularity: "word",
    parts: [{ start: 0, end: 4 }],
    marks: [
      { part: 0, start: 0, end: 0.5, charStart: 0, charEnd: 5 },
      { part: 0, start: 0.5, end: 1.0, charStart: 6, charEnd: 11 },
      { part: 0, start: 2.0, end: 3.0, charStart: 13, charEnd: 19 },
      { part: 0, start: 3.0, end: 4.0, charStart: 20, charEnd: 24 },
    ],
  }

  it("splits blank-line paragraph char ranges", () => {
    expect(paragraphCharRanges(text)).toEqual([
      { charStart: 0, charEnd: 11 },
      { charStart: 13, charEnd: 24 },
    ])
  })

  it("builds one audio span per paragraph and cuts before the next", () => {
    expect(partsFromParagraphMarks(text, timeline, 4)).toEqual([
      { start: 0, end: 1.0 },
      { start: 2.0, end: 4.0 },
    ])
    // If a mark end spills past the next paragraph's first mark, clamp it.
    const spilled: Timeline = {
      ...timeline,
      marks: [
        { part: 0, start: 0, end: 2.5, charStart: 0, charEnd: 11 },
        { part: 0, start: 2.0, end: 3.0, charStart: 13, charEnd: 19 },
        { part: 0, start: 3.0, end: 4.0, charStart: 20, charEnd: 24 },
      ],
    }
    expect(partsFromParagraphMarks(text, spilled, 4)[0]).toEqual({
      start: 0,
      end: 2.0,
    })
  })

  it("maps a char offset to a paragraph index", () => {
    expect(partIndexAtChar(text, 0)).toBe(0)
    expect(partIndexAtChar(text, 10)).toBe(0)
    expect(partIndexAtChar(text, 13)).toBe(1)
  })

  it("finds the segment for a side-local audio time", () => {
    const segments = buildDualSegments(
      [
        { start: 0, end: 1 },
        { start: 2, end: 4 },
      ],
      [
        { start: 0, end: 1.5 },
        { start: 1.5, end: 3 },
      ]
    )
    expect(segmentIndexAtLocalTime(segments, "primary", 0.5)).toBe(0)
    expect(segmentIndexAtLocalTime(segments, "primary", 2.5)).toBe(2)
    expect(segmentIndexAtLocalTime(segments, "secondary", 2)).toBe(3)
  })

  it("interleaves L1/L2 paragraph spans for dual", () => {
    const primary = partsForDual(text, timeline, 4)
    const secondary = partsForDual(text, timeline, 4)
    const segments = buildDualSegments(primary, secondary)
    expect(segments.map((s) => [s.side, s.part])).toEqual([
      ["primary", 0],
      ["secondary", 0],
      ["primary", 1],
      ["secondary", 1],
    ])
  })

  it("remaps mark char offsets into a paragraph", () => {
    const view = paragraphMarkView(timeline, { charStart: 13, charEnd: 24 })
    expect(view.indices).toEqual([2, 3])
    expect(view.marks[2]?.charStart).toBe(0)
    expect(view.marks[2]?.charEnd).toBe(6)
  })
})

describe("helpers", () => {
  it("softSentenceRange covers the full paragraph", () => {
    expect(softSentenceRange("hello")).toEqual({ charStart: 0, charEnd: 5 })
  })

  it("segmentFinished respects epsilon", () => {
    const segment = buildDualSegments(primaryParts, secondaryParts)[0]!
    expect(segmentFinished(segment, 0.96)).toBe(true)
    expect(segmentFinished(segment, 0.5)).toBe(false)
  })
})
