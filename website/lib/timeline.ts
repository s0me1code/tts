/** Read-along timeline for processed mono audio. */

export type TimelineMark = {
  part: number
  start: number
  end: number
  charStart: number | null
  charEnd: number | null
}

export type Timeline = {
  granularity: "word" | "sentence"
  parts: { start: number; end: number }[]
  marks: TimelineMark[]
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

/** Global mark indices grouped by part. */
export function marksByPart(timeline: Timeline): number[][] {
  const groups: number[][] = timeline.parts.map(() => [])
  timeline.marks.forEach((mark, index) => {
    groups[mark.part]?.push(index)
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
    marks.push({
      part: m.part,
      start: m.start,
      end: m.end,
      charStart: typeof m.charStart === "number" ? m.charStart : null,
      charEnd: typeof m.charEnd === "number" ? m.charEnd : null,
    })
  }
  return { granularity: r.granularity, parts, marks }
}
