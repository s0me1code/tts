import { BrowseVoices } from "@/components/browse/browse-voices"
import {
  listVoiceCards,
  listVoiceInstallInfo,
  seedKokoroCatalog,
} from "@/db/voices"

export default async function Page() {
  await seedKokoroCatalog()
  const [voices, installInfos] = await Promise.all([
    listVoiceCards(),
    listVoiceInstallInfo(),
  ])
  const installByVoiceId = Object.fromEntries(
    installInfos.map((info) => [info.id, info])
  )

  return (
    <BrowseVoices voices={voices} installByVoiceId={installByVoiceId} />
  )
}
