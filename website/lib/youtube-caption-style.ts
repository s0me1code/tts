/** Shared caption style contract (mirrors helper/app/caption_style.py). */

export type YoutubeCaptionVerticalAlign = "top" | "center" | "bottom"

export type YoutubeCaptionStyle = {
  width: 1920
  height: 1080
  backgroundColor: string
  textColor: string
  highlightColor: string
  boxColor: string
  boxPadding: number
  verticalAlign: YoutubeCaptionVerticalAlign
  maxWidthFraction: number
  fontSize: number
}

export const DEFAULT_YOUTUBE_CAPTION_STYLE: YoutubeCaptionStyle = {
  width: 1920,
  height: 1080,
  backgroundColor: "#0f172a",
  textColor: "#e2e8f0",
  highlightColor: "#38bdf8",
  boxColor: "rgba(15, 23, 42, 0.72)",
  boxPadding: 48,
  verticalAlign: "center",
  maxWidthFraction: 0.8,
  fontSize: 56,
}

export const PREVIEW_DURATION_SECONDS = 60

export function normalizeYoutubeCaptionStyle(
  raw: Partial<YoutubeCaptionStyle> | null | undefined
): YoutubeCaptionStyle {
  const base = { ...DEFAULT_YOUTUBE_CAPTION_STYLE }
  if (!raw) return base
  return {
    width: 1920,
    height: 1080,
    backgroundColor:
      typeof raw.backgroundColor === "string" && raw.backgroundColor.trim()
        ? raw.backgroundColor.trim()
        : base.backgroundColor,
    textColor:
      typeof raw.textColor === "string" && raw.textColor.trim()
        ? raw.textColor.trim()
        : base.textColor,
    highlightColor:
      typeof raw.highlightColor === "string" && raw.highlightColor.trim()
        ? raw.highlightColor.trim()
        : base.highlightColor,
    boxColor:
      typeof raw.boxColor === "string" && raw.boxColor.trim()
        ? raw.boxColor.trim()
        : base.boxColor,
    boxPadding:
      typeof raw.boxPadding === "number" && raw.boxPadding > 0
        ? Math.round(raw.boxPadding)
        : base.boxPadding,
    verticalAlign:
      raw.verticalAlign === "top" ||
      raw.verticalAlign === "center" ||
      raw.verticalAlign === "bottom"
        ? raw.verticalAlign
        : base.verticalAlign,
    maxWidthFraction:
      typeof raw.maxWidthFraction === "number" &&
      raw.maxWidthFraction >= 0.2 &&
      raw.maxWidthFraction <= 1
        ? raw.maxWidthFraction
        : base.maxWidthFraction,
    fontSize:
      typeof raw.fontSize === "number" && raw.fontSize > 0
        ? Math.round(raw.fontSize)
        : base.fontSize,
  }
}
