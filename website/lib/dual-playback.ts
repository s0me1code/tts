import type { Timeline, TimelineMark } from "@/lib/timeline"

export type DualSide = "primary" | "secondary"

export type DualSegment = {
  side: DualSide
  part: number
  start: number
  end: number
  index: number
}

export type CharRange = { charStart: number; charEnd: number }

/** Character spans of blank-line paragraphs inside `text`. */
export function paragraphCharRanges(text: string): CharRange[] {
  if (!text) return [{ charStart: 0, charEnd: 0 }]
  const ranges: CharRange[] = []
  const re = /\n\s*\n/g
  let last = 0
  let match: RegExpExecArray | null
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) {
      ranges.push({ charStart: last, charEnd: match.index })
    }
    last = match.index + match[0].length
  }
  if (last < text.length || ranges.length === 0) {
    ranges.push({ charStart: last, charEnd: text.length })
  }
  return ranges
}

/**
 * Build per-paragraph audio spans from word/sentence marks.
 * Mono helper timelines are one part for the whole file — paragraphs come from text.
 */
export function partsFromParagraphMarks(
  text: string,
  timeline: Timeline | null,
  durationSeconds: number
): { start: number; end: number }[] {
  const ranges = paragraphCharRanges(text)
  const duration =
    Number.isFinite(durationSeconds) && durationSeconds > 0
      ? durationSeconds
      : timeline?.parts[timeline.parts.length - 1]?.end ?? 0

  if (!timeline || timeline.marks.length === 0) {
    const n = Math.max(1, ranges.length)
    const slice = duration / n
    return ranges.map((_, index) => ({
      start: index * slice,
      end: index === n - 1 ? duration : (index + 1) * slice,
    }))
  }

  return ranges.map((range, index) => {
    const marks = timeline.marks.filter(
      (mark) =>
        mark.charStart != null &&
        mark.charEnd != null &&
        mark.charStart < range.charEnd &&
        mark.charEnd > range.charStart
    )
    const nextRange = ranges[index + 1]
    const nextMarks = nextRange
      ? timeline.marks.filter(
          (mark) =>
            mark.charStart != null &&
            mark.charEnd != null &&
            mark.charStart < nextRange.charEnd &&
            mark.charEnd > nextRange.charStart
        )
      : []
    // Cut at the next paragraph's first mark so L2/L1 never spill into the next unit.
    const nextStart = nextMarks[0]?.start
    if (marks.length > 0) {
      const start = marks[0]!.start
      const markEnd = Math.max(start, marks[marks.length - 1]!.end)
      const end =
        nextStart != null ? Math.max(start, Math.min(markEnd, nextStart)) : markEnd
      return { start, end }
    }
    // No marks in this paragraph — carve an even slice as a fallback.
    const n = Math.max(1, ranges.length)
    const slice = duration / n
    return {
      start: index * slice,
      end: index === n - 1 ? duration : (index + 1) * slice,
    }
  })
}

/** Paragraph index for a character offset (mono timelines keep mark.part === 0). */
export function partIndexAtChar(
  text: string,
  charOffset: number
): number {
  const ranges = paragraphCharRanges(text)
  for (let i = 0; i < ranges.length; i++) {
    const range = ranges[i]!
    if (charOffset >= range.charStart && charOffset < range.charEnd) return i
    if (i === ranges.length - 1 && charOffset <= range.charEnd) return i
  }
  return 0
}

/** Which interleaved segment owns this side's local audio time. */
export function segmentIndexAtLocalTime(
  segments: readonly DualSegment[],
  side: DualSide,
  localTime: number
): number {
  const sideSegments = segments.filter((segment) => segment.side === side)
  if (sideSegments.length === 0) return 0
  for (let i = sideSegments.length - 1; i >= 0; i--) {
    const segment = sideSegments[i]!
    if (localTime >= segment.start - 0.01) return segment.index
  }
  return sideSegments[0]!.index
}

/** Prefer paragraph-derived spans; fall back to timeline parts / whole file. */
export function partsForDual(
  text: string,
  timeline: Timeline | null,
  durationSeconds: number
): { start: number; end: number }[] {
  const fromParagraphs = partsFromParagraphMarks(text, timeline, durationSeconds)
  if (fromParagraphs.length > 0) return fromParagraphs
  if (timeline && timeline.parts.length > 0) return timeline.parts
  const end =
    Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : 0
  return [{ start: 0, end }]
}

/**
 * Build interleaved playlist: for each shared part index, primary then secondary.
 * Uses the shorter length when paragraph counts differ.
 */
export function buildDualSegments(
  primaryParts: readonly { start: number; end: number }[],
  secondaryParts: readonly { start: number; end: number }[]
): DualSegment[] {
  const n = Math.min(primaryParts.length, secondaryParts.length)
  const segments: DualSegment[] = []
  for (let i = 0; i < n; i++) {
    const primary = primaryParts[i]!
    const secondary = secondaryParts[i]!
    segments.push({
      side: "primary",
      part: i,
      start: primary.start,
      end: primary.end,
      index: segments.length,
    })
    segments.push({
      side: "secondary",
      part: i,
      start: secondary.start,
      end: secondary.end,
      index: segments.length,
    })
  }
  return segments
}

export function advanceSegment(
  segments: readonly DualSegment[],
  currentIndex: number
): number | null {
  const next = currentIndex + 1
  if (next < 0 || next >= segments.length) return null
  return next
}

export function seekToPartSide(
  segments: readonly DualSegment[],
  part: number,
  side: DualSide
): number {
  const index = segments.findIndex(
    (segment) => segment.part === part && segment.side === side
  )
  return index >= 0 ? index : 0
}

/** Soft sentence highlight: the full current paragraph on a side. */
export function softSentenceRange(text: string): {
  charStart: number
  charEnd: number
} {
  return { charStart: 0, charEnd: text.length }
}

export function virtualDuration(segments: readonly DualSegment[]): number {
  return segments.reduce(
    (sum, segment) => sum + Math.max(0, segment.end - segment.start),
    0
  )
}

/** Elapsed virtual time across completed segments + progress in the current one. */
export function virtualTime(
  segments: readonly DualSegment[],
  segmentIndex: number,
  localTime: number
): number {
  let elapsed = 0
  for (let i = 0; i < segmentIndex; i++) {
    const segment = segments[i]
    if (!segment) break
    elapsed += Math.max(0, segment.end - segment.start)
  }
  const current = segments[segmentIndex]
  if (!current) return elapsed
  const clamped = Math.min(Math.max(localTime, current.start), current.end)
  return elapsed + Math.max(0, clamped - current.start)
}

/** Map a virtual seek position back to a segment + local audio time. */
export function seekVirtual(
  segments: readonly DualSegment[],
  time: number
): { segmentIndex: number; localTime: number } {
  if (segments.length === 0) return { segmentIndex: 0, localTime: 0 }
  let remaining = Math.max(0, time)
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i]!
    const length = Math.max(0, segment.end - segment.start)
    if (remaining < length || i === segments.length - 1) {
      return {
        segmentIndex: i,
        localTime: segment.start + Math.min(remaining, length),
      }
    }
    remaining -= length
  }
  const last = segments[segments.length - 1]!
  return { segmentIndex: last.index, localTime: last.end }
}

/** True when local playback has reached (or passed) the segment end. */
export function segmentFinished(
  segment: DualSegment,
  localTime: number,
  epsilon = 0.08
): boolean {
  return localTime >= segment.end - epsilon
}

/**
 * Mark indices whose char spans fall in a paragraph, with char offsets shifted
 * to be relative to that paragraph (for splitPart).
 */
export function paragraphMarkView(
  timeline: Timeline,
  range: CharRange
): { indices: number[]; marks: TimelineMark[] } {
  const indices: number[] = []
  const marks = timeline.marks.map((mark, index) => {
    if (
      mark.charStart == null ||
      mark.charEnd == null ||
      mark.charStart >= range.charEnd ||
      mark.charEnd <= range.charStart
    ) {
      return mark
    }
    indices.push(index)
    return {
      ...mark,
      charStart: mark.charStart - range.charStart,
      charEnd: mark.charEnd - range.charStart,
    }
  })
  return { indices, marks }
}
