import type { VoiceSampleKind } from "@/db/voice-types"

const DEFAULT_HELPER_BASE =
  process.env.NEXT_PUBLIC_HELPER_URL ?? "http://127.0.0.1:8000"

/** Relative site stream URL (browser → Next → R2). */
export function siteSampleUrl(
  voiceId: string,
  kind: VoiceSampleKind
): string {
  return `/api/voices/${voiceId}/sample?kind=${kind}`
}

/** Absolute site stream URL for the helper to download from. */
export function absoluteSiteSampleUrl(
  voiceId: string,
  kind: VoiceSampleKind,
  origin: string = typeof window !== "undefined" ? window.location.origin : ""
): string {
  const path = siteSampleUrl(voiceId, kind)
  if (!origin) return path
  return `${origin.replace(/\/$/, "")}${path}`
}

/** Local helper-served sample after install. */
export function helperSampleUrl(
  voiceId: string,
  kind: VoiceSampleKind,
  baseUrl: string = DEFAULT_HELPER_BASE
): string {
  return `${baseUrl.replace(/\/$/, "")}/voice-samples/${encodeURIComponent(voiceId)}/${encodeURIComponent(kind)}`
}

/** @deprecated use siteSampleUrl */
export function voiceSampleUrl(
  voiceId: string,
  kind: VoiceSampleKind
): string {
  return siteSampleUrl(voiceId, kind)
}
