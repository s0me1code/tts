/** Read-along timeline (adapted from 2026/tts; supports dual-language sides). */

/** Which text a dual-language mark points into. */
export type TimelineSide = "primary" | "secondary"

export type TimelineMark = {
  part: number
  start: number
  end: number
  charStart: number | null
  charEnd: number | null
  /** Dual-language runs only; offsets are into that side's text. */
  side?: TimelineSide
  /** Dual-language runs only; index into `Timeline.sentences`. */
  sentence?: number
}

type CharRange = { charStart: number; charEnd: number }

/** A paragraph and its translation, spoken one after the other. */
export type TimelineSentence = {
  part: number
  start: number
  end: number
  primary: CharRange
  secondary: CharRange
}

export type Timeline = {
  granularity: "word" | "sentence"
  parts: { start: number; end: number }[]
  marks: TimelineMark[]
  /** Present when the run is read in two languages. */
  sentences?: TimelineSentence[]
}

export type ReadAlongPosition = { part: number; mark: number }

export const NO_POSITION: ReadAlongPosition = { part: -1, mark: -1 }

function lastStartedAt(
  items: readonly { start: number }[],
  time: number
): number {
  let low = 0
  let high = items.length - 1
  let found = -1
  while (low <= high) {
    const mid = (low + high) >> 1
    if (items[mid]!.start <= time) {
      found = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  return found
}

/**
 * A mark stays active until the next one starts, but never past the end of its part.
 */
export function locate(timeline: Timeline, time: number): ReadAlongPosition {
  const part = lastStartedAt(timeline.parts, time)
  const mark = lastStartedAt(timeline.marks, time)
  const inPart =
    mark >= 0 &&
    timeline.marks[mark]!.part === part &&
    time <= timeline.parts[part]!.end
  return { part, mark: inPart ? mark : -1 }
}

/** Which language a dual-language run is reading at `time`. */
export function sideAt(
  timeline: Timeline,
  time: number
): TimelineSide | undefined {
  return timeline.marks[lastStartedAt(timeline.marks, time)]?.side
}

/** Global mark indices grouped by part; with `side`, only that side's marks. */
export function marksByPart(
  timeline: Timeline,
  side?: TimelineSide
): number[][] {
  const groups: number[][] = timeline.parts.map(() => [])
  timeline.marks.forEach((mark, index) => {
    if (side === undefined || mark.side === side) {
      groups[mark.part]?.push(index)
    }
  })
  return groups
}

export type TextRun = { text: string; mark: number | null }

export function splitPart(
  text: string,
  markIndices: readonly number[],
  marks: readonly TimelineMark[]
): TextRun[] {
  const runs: TextRun[] = []
  let cursor = 0
  for (const index of markIndices) {
    const { charStart, charEnd } = marks[index]!
    if (
      charStart === null ||
      charEnd === null ||
      charStart < cursor ||
      charEnd > text.length
    ) {
      continue
    }
    if (charStart > cursor) {
      runs.push({ text: text.slice(cursor, charStart), mark: null })
    }
    runs.push({ text: text.slice(charStart, charEnd), mark: index })
    cursor = charEnd
  }
  if (cursor < text.length) {
    runs.push({ text: text.slice(cursor), mark: null })
  }
  return runs
}

function parseCharRange(raw: unknown): CharRange | null {
  if (typeof raw !== "object" || raw === null) return null
  const r = raw as Record<string, unknown>
  if (typeof r.charStart !== "number" || typeof r.charEnd !== "number") {
    return null
  }
  return { charStart: r.charStart, charEnd: r.charEnd }
}

export function parseTimeline(raw: unknown): Timeline | null {
  if (typeof raw !== "object" || raw === null) return null
  const r = raw as Record<string, unknown>
  if (r.granularity !== "word" && r.granularity !== "sentence") return null
  if (!Array.isArray(r.parts) || !Array.isArray(r.marks)) return null
  const parts: Timeline["parts"] = []
  for (const part of r.parts) {
    if (typeof part !== "object" || part === null) return null
    const p = part as Record<string, unknown>
    if (typeof p.start !== "number" || typeof p.end !== "number") return null
    parts.push({ start: p.start, end: p.end })
  }
  const marks: TimelineMark[] = []
  for (const mark of r.marks) {
    if (typeof mark !== "object" || mark === null) return null
    const m = mark as Record<string, unknown>
    if (
      typeof m.part !== "number" ||
      typeof m.start !== "number" ||
      typeof m.end !== "number"
    ) {
      return null
    }
    const entry: TimelineMark = {
      part: m.part,
      start: m.start,
      end: m.end,
      charStart: typeof m.charStart === "number" ? m.charStart : null,
      charEnd: typeof m.charEnd === "number" ? m.charEnd : null,
    }
    if (m.side === "primary" || m.side === "secondary") {
      entry.side = m.side
    }
    if (typeof m.sentence === "number") {
      entry.sentence = m.sentence
    }
    marks.push(entry)
  }
  const timeline: Timeline = { granularity: r.granularity, parts, marks }
  if (Array.isArray(r.sentences)) {
    const sentences: TimelineSentence[] = []
    for (const sentence of r.sentences) {
      if (typeof sentence !== "object" || sentence === null) return null
      const s = sentence as Record<string, unknown>
      const primary = parseCharRange(s.primary)
      const secondary = parseCharRange(s.secondary)
      if (
        typeof s.part !== "number" ||
        typeof s.start !== "number" ||
        typeof s.end !== "number" ||
        !primary ||
        !secondary
      ) {
        return null
      }
      sentences.push({
        part: s.part,
        start: s.start,
        end: s.end,
        primary,
        secondary,
      })
    }
    timeline.sentences = sentences
  }
  return timeline
}
