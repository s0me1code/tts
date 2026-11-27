import { describe, expect, it } from "vitest"

import {
  locate,
  marksByPart,
  parseTimeline,
  sideAt,
  splitPart,
  type Timeline,
} from "./timeline"

const sample = parseTimeline({
  granularity: "word",
  parts: [{ start: 0, end: 2 }],
  marks: [
    { part: 0, start: 0, end: 0.4, charStart: 0, charEnd: 5 },
    { part: 0, start: 0.5, end: 1.0, charStart: 6, charEnd: 11 },
  ],
})!

const dualBase: Timeline = {
  granularity: "word",
  parts: [
    { start: 0, end: 4 },
    { start: 4, end: 8 },
  ],
  marks: [
    { part: 0, start: 0, end: 0.9, charStart: 0, charEnd: 5, side: "primary" },
    {
      part: 0,
      start: 1.0,
      end: 1.9,
      charStart: 6,
      charEnd: 11,
      side: "primary",
    },
    {
      part: 0,
      start: 2.0,
      end: 2.9,
      charStart: 0,
      charEnd: 4,
      side: "secondary",
    },
    {
      part: 0,
      start: 3.0,
      end: 3.9,
      charStart: 5,
      charEnd: 9,
      side: "secondary",
    },
    { part: 1, start: 4, end: 5.9, charStart: 0, charEnd: 3, side: "primary" },
    {
      part: 1,
      start: 6,
      end: 7.9,
      charStart: 0,
      charEnd: 3,
      side: "secondary",
    },
  ],
}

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

  it("parses dual-language side and sentences", () => {
    const parsed = parseTimeline({
      granularity: "word",
      parts: [{ start: 0, end: 2 }],
      marks: [
        {
          part: 0,
          start: 0,
          end: 1,
          charStart: 0,
          charEnd: 1,
          side: "primary",
          sentence: 0,
        },
      ],
      sentences: [
        {
          part: 0,
          start: 0,
          end: 2,
          primary: { charStart: 0, charEnd: 1 },
          secondary: { charStart: 0, charEnd: 2 },
        },
      ],
    })
    expect(parsed?.marks[0]?.side).toBe("primary")
    expect(parsed?.sentences?.[0]?.secondary.charEnd).toBe(2)
  })
})

describe("marksByPart", () => {
  it("filters by side when dual", () => {
    expect(marksByPart(dualBase, "primary")).toEqual([[0, 1], [4]])
    expect(marksByPart(dualBase, "secondary")).toEqual([[2, 3], [5]])
  })
})

describe("sideAt", () => {
  it("follows the last word that started, through pauses", () => {
    expect(sideAt(dualBase, 0.95)).toBe("primary")
    expect(sideAt(dualBase, 2.1)).toBe("secondary")
    expect(sideAt(dualBase, 3.5)).toBe("secondary")
    expect(sideAt(dualBase, 6.5)).toBe("secondary")
  })

  it("has no side before the first word or on a one-language page", () => {
    expect(
      sideAt(
        {
          ...dualBase,
          marks: dualBase.marks.map((mark) => ({
            ...mark,
            start: mark.start + 1,
          })),
        },
        0.5
      )
    ).toBeUndefined()
    expect(sideAt(sample, 0.6)).toBeUndefined()
  })
})
