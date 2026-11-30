import { BrowseProcessed } from "@/components/processed/browse-processed"
import { listVoiceCards } from "@/db/voices"
import { getOptionalAccount } from "@/lib/auth"

export default async function Page() {
  const account = await getOptionalAccount()
  const voices = await listVoiceCards(account?.id ?? null)
  const voiceNames = Object.fromEntries(
    voices.map((voice) => [voice.id, voice.name])
  )

  return <BrowseProcessed voiceNames={voiceNames} />
}
