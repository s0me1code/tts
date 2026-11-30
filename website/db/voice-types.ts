export type VoiceCard = {
  id: string
  name: string
  tags: string[]
  modelId: string
  modelName: string
  engine: string
  engineVoiceId: string
  hasOriginalSample: boolean
  hasProcessedSample: boolean
  /** local | cloud | nc — derived for browse filters */
  delivery: "local" | "cloud" | "nc"
  freeTierNote: string | null
  tryUrl: string | null
  /** public | private — shown in voice detail, not on the card */
  visibility: "private" | "public"
  /** User-owned clone (accountId set). Detail only. */
  isCloned: boolean
  /** Viewer owns this voice. Detail only. */
  isMine: boolean
}

export type VoiceInstallInfo = {
  id: string
  name: string
  modelId: string
  modelName: string
  engineVoiceId: string
  sizeBytes: number
  hardwareRequirements: string
}

export type VoiceSampleKind = "original" | "processed"
