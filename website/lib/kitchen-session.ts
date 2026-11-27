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
  secondarySourceMode: "source",
  primaryLanguageCode: null,
  secondaryLanguageCode: null,
  /** Default on so dual Source keeps the translate path. */
  useGoogleTranslate: true,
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
      secondarySourceMode: isSourceMode(r.secondarySourceMode)
        ? r.secondarySourceMode
        : "source",
      primaryLanguageCode: asNullableString(r.primaryLanguageCode),
      secondaryLanguageCode: asNullableString(r.secondaryLanguageCode),
      // Missing key (older sessions) → true so dual Source still translates.
      useGoogleTranslate: r.useGoogleTranslate !== false,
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
      secondarySourceMode: session.secondarySourceMode,
      primaryLanguageCode: session.primaryLanguageCode,
      secondaryLanguageCode: session.secondaryLanguageCode,
      useGoogleTranslate: session.useGoogleTranslate,
    })
  )
}
