import { CommunitySharingPrompt } from "@/components/community-sharing-prompt"
import { CreateTierList } from "@/components/tier-lists/create-tier-list"
import {
  listVoiceCards,
  seedKokoroCatalog,
  seedQwenCatalog,
} from "@/db/voices"
import { requireWriteAccessOrPrompt } from "@/lib/require-write-access"

export default async function Page() {
  const { prompt } = await requireWriteAccessOrPrompt()

  if (prompt) {
    return <CommunitySharingPrompt />
  }

  await seedKokoroCatalog()
  await seedQwenCatalog()
  const voices = await listVoiceCards()

  return <CreateTierList voices={voices} />
}
