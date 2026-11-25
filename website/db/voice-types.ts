export type VoiceCard = {
  id: string
  name: string
  tags: string[]
  modelId: string
  modelName: string
  engineVoiceId: string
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
