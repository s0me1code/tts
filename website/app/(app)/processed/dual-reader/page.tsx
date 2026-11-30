import { BrowseDualReader } from "@/components/processed/browse-dual-reader"
import { listVoiceCards } from "@/db/voices"
import { getOptionalAccount } from "@/lib/auth"

export default async function Page() {
  const account = await getOptionalAccount()
  const voices = await listVoiceCards(account?.id ?? null)
  const voiceNames = Object.fromEntries(
    voices.map((voice) => [voice.id, voice.name])
  )

  return <BrowseDualReader voiceNames={voiceNames} />
}
