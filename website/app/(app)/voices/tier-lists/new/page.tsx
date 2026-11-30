import { CommunitySharingPrompt } from "@/components/community-sharing-prompt"
import { CreateTierList } from "@/components/tier-lists/create-tier-list"
import {
  listVoiceCards,
  seedAllVoiceCatalogs,
} from "@/db/voices"
import { requireWriteAccessOrPrompt } from "@/lib/require-write-access"

export default async function Page() {
  const access = await requireWriteAccessOrPrompt()

  if (access.prompt) {
    return <CommunitySharingPrompt />
  }

  await seedAllVoiceCatalogs()
  const voices = await listVoiceCards(access.account.id)

  return <CreateTierList voices={voices} />
}
