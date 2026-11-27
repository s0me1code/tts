/**
 * Kitchen resume state: last voice + source selection.
 * Client-only (localStorage), same pattern as Saved picks.
 */

export type KitchenSourceMode = "paste" | "source"

export type KitchenSession = {
  selectedVoiceId: string | null
  selectedCollectionId: string | null
  sourceMode: KitchenSourceMode
  selectedPickId: string | null
  selectedPlaylistId: string | null
}

const STORAGE_KEY = "tts.kitchen-session.v1"

const EMPTY: KitchenSession = {
  selectedVoiceId: null,
  selectedCollectionId: null,
  sourceMode: "paste",
  selectedPickId: null,
  selectedPlaylistId: null,
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof localStorage !== "undefined"
}

function isSourceMode(value: unknown): value is KitchenSourceMode {
  return value === "paste" || value === "source"
}

export function loadKitchenSession(): KitchenSession {
  if (!isBrowser()) return { ...EMPTY }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...EMPTY }
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== "object") return { ...EMPTY }
    const r = parsed as Record<string, unknown>
    return {
      selectedVoiceId:
        typeof r.selectedVoiceId === "string" ? r.selectedVoiceId : null,
      selectedCollectionId:
        typeof r.selectedCollectionId === "string"
          ? r.selectedCollectionId
          : null,
      sourceMode: isSourceMode(r.sourceMode) ? r.sourceMode : "paste",
      selectedPickId:
        typeof r.selectedPickId === "string" ? r.selectedPickId : null,
      selectedPlaylistId:
        typeof r.selectedPlaylistId === "string"
          ? r.selectedPlaylistId
          : null,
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
      selectedVoiceId: session.selectedVoiceId,
      selectedCollectionId: session.selectedCollectionId,
      sourceMode: session.sourceMode,
      selectedPickId: session.selectedPickId,
      selectedPlaylistId: session.selectedPlaylistId,
    })
  )
}
