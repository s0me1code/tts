import { BrowseProcessed } from "@/components/processed/browse-processed"
import { listVoiceCards } from "@/db/voices"

export default async function Page() {
  const voices = await listVoiceCards()
  const voiceNames = Object.fromEntries(
    voices.map((voice) => [voice.id, voice.name])
  )

  return <BrowseProcessed voiceNames={voiceNames} />
}
