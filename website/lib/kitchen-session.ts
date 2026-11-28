/**
 * Kitchen resume state: voices + source selection + dual-language side.
 * Language is a session layer under one Saved pick (not a second pick).
 * Client-only (localStorage).
 */

export type KitchenSourceMode = "paste" | "source"

export type KitchenSession = {
  /** Mix-voices / single: one or more selected catalog voices. */
  selectedVoiceIds: string[]
  /** Dual-language secondary side voice (ignored when dualLanguage is false). */
  secondaryVoiceId: string | null
  selectedCollectionId: string | null
  /** Dual-language L2 voice collection filter (independent of primary). */
  secondaryCollectionId: string | null
  sourceMode: KitchenSourceMode
  selectedPickId: string | null
  selectedPlaylistId: string | null
  dualLanguage: boolean
  /**
   * Round-robin chapters across multiple selected voices.
   * Mutually exclusive with dualLanguage.
   */
  mixVoices: boolean
  /** Dual second side mode (paste text vs same pick / source). */
  secondarySourceMode: KitchenSourceMode
  /** Language for primary side (pick or paste). */
  primaryLanguageCode: string | null
  /** Language for secondary dual side. */
  secondaryLanguageCode: string | null
  /**
   * Dual L2: translate L1 chapter text via helper Google Translate.
   * When false, dual Source requires pasted L2 text.
   */
  useGoogleTranslate: boolean
  /**
   * Source-mode chapter range. Null when an older session never stored them
   * (kitchen then falls back to lastChapter + 1).
   */
  chapterFrom: number | null
  chapterTo: number | null
}

const STORAGE_KEY = "tts.kitchen-session.v1"

const EMPTY: KitchenSession = {
  selectedVoiceIds: [],
  secondaryVoiceId: null,
  selectedCollectionId: null,
  secondaryCollectionId: null,
  sourceMode: "paste",
  selectedPickId: null,
  selectedPlaylistId: null,
  dualLanguage: false,
  mixVoices: false,
  secondarySourceMode: "source",
  primaryLanguageCode: null,
  secondaryLanguageCode: null,
  /** Default on so dual Source keeps the translate path. */
  useGoogleTranslate: true,
  chapterFrom: null,
  chapterTo: null,
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof localStorage !== "undefined"
}

function isSourceMode(value: unknown): value is KitchenSourceMode {
  return value === "paste" || value === "source"
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((v): v is string => typeof v === "string" && v.length > 0)
}

function asNullableString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null
}

function asPositiveIntOrNull(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null
  const n = Math.trunc(value)
  return n >= 1 ? n : null
}

export function loadKitchenSession(): KitchenSession {
  if (!isBrowser()) return { ...EMPTY }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...EMPTY }
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== "object") return { ...EMPTY }
    const r = parsed as Record<string, unknown>

    let selectedVoiceIds = asStringArray(r.selectedVoiceIds)
    // Migrate v1 single selectedVoiceId.
    if (
      selectedVoiceIds.length === 0 &&
      typeof r.selectedVoiceId === "string" &&
      r.selectedVoiceId
    ) {
      selectedVoiceIds = [r.selectedVoiceId]
    }

    return {
      selectedVoiceIds,
      secondaryVoiceId: asNullableString(r.secondaryVoiceId),
      selectedCollectionId: asNullableString(r.selectedCollectionId),
      secondaryCollectionId: asNullableString(r.secondaryCollectionId),
      sourceMode: isSourceMode(r.sourceMode) ? r.sourceMode : "paste",
      selectedPickId: asNullableString(r.selectedPickId),
      selectedPlaylistId: asNullableString(r.selectedPlaylistId),
      dualLanguage: r.dualLanguage === true,
      // Older sessions with several voices were already mixing.
      mixVoices:
        r.mixVoices === true ||
        (r.mixVoices !== false &&
          r.dualLanguage !== true &&
          selectedVoiceIds.length > 1),
      secondarySourceMode: isSourceMode(r.secondarySourceMode)
        ? r.secondarySourceMode
        : "source",
      primaryLanguageCode: asNullableString(r.primaryLanguageCode),
      secondaryLanguageCode: asNullableString(r.secondaryLanguageCode),
      // Missing key (older sessions) → true so dual Source still translates.
      useGoogleTranslate: r.useGoogleTranslate !== false,
      chapterFrom: asPositiveIntOrNull(r.chapterFrom),
      chapterTo: asPositiveIntOrNull(r.chapterTo),
    }
  } catch {
    return { ...EMPTY }
  }
}

export function saveKitchenSession(session: KitchenSession): void {
  if (!isBrowser()) return
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      selectedVoiceIds: session.selectedVoiceIds,
      secondaryVoiceId: session.secondaryVoiceId,
      selectedCollectionId: session.selectedCollectionId,
      secondaryCollectionId: session.secondaryCollectionId,
      sourceMode: session.sourceMode,
      selectedPickId: session.selectedPickId,
      selectedPlaylistId: session.selectedPlaylistId,
      dualLanguage: session.dualLanguage,
      mixVoices: session.mixVoices,
      secondarySourceMode: session.secondarySourceMode,
      primaryLanguageCode: session.primaryLanguageCode,
      secondaryLanguageCode: session.secondaryLanguageCode,
      useGoogleTranslate: session.useGoogleTranslate,
      chapterFrom: session.chapterFrom,
      chapterTo: session.chapterTo,
    })
  )
}
