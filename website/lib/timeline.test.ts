import { describe, expect, it } from "vitest"

import { locate, parseTimeline, splitPart } from "./timeline"

const sample = parseTimeline({
  granularity: "word",
  parts: [{ start: 0, end: 2 }],
  marks: [
    { part: 0, start: 0, end: 0.4, charStart: 0, charEnd: 5 },
    { part: 0, start: 0.5, end: 1.0, charStart: 6, charEnd: 11 },
  ],
})!

describe("timeline", () => {
  it("locates the active mark", () => {
    expect(locate(sample, 0.2).mark).toBe(0)
    expect(locate(sample, 0.6).mark).toBe(1)
    expect(locate(sample, 1.5).mark).toBe(1)
  })

  it("splits text into marked runs", () => {
    const runs = splitPart("Hello world", [0, 1], sample.marks)
    expect(runs).toEqual([
      { text: "Hello", mark: 0 },
      { text: " ", mark: null },
      { text: "world", mark: 1 },
    ])
  })

  it("rejects invalid timeline payloads", () => {
    expect(parseTimeline({})).toBeNull()
  })
})
