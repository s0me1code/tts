export type VoiceCard = {
  id: string
  name: string
  tags: string[]
  modelId: string
  modelName: string
  engineVoiceId: string
  hasOriginalSample: boolean
  hasProcessedSample: boolean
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
