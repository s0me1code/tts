import { BrowseDualReader } from "@/components/processed/browse-dual-reader"
import { listVoiceCards } from "@/db/voices"

export default async function Page() {
  const voices = await listVoiceCards()
  const voiceNames = Object.fromEntries(
    voices.map((voice) => [voice.id, voice.name])
  )

  return <BrowseDualReader voiceNames={voiceNames} />
}
