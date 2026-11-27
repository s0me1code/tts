import { notFound } from "next/navigation"

import { TierListDetailView } from "@/components/tier-lists/tier-list-detail"
import { canSeeCommunityData } from "@/db/accounts"
import { getTierListForViewer } from "@/db/tier-lists"
import { getTierListVoteStates } from "@/db/votes"
import {
  listVoiceCards,
  seedKokoroCatalog,
  seedQwenCatalog,
} from "@/db/voices"
import { getOptionalAccount } from "@/lib/auth"

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const account = await getOptionalAccount()
  const detail = await getTierListForViewer(id, account?.id ?? null)
  if (!detail) notFound()

  await seedKokoroCatalog()
  await seedQwenCatalog()
  const catalogVoices = detail.isOwner ? await listVoiceCards() : []
  const canVote = canSeeCommunityData(account?.communitySharing)
  const votes =
    canVote && detail.visibility === "public"
      ? await getTierListVoteStates(
          [detail.id],
          account?.id ?? null,
          account?.communitySharing ?? null
        )
      : {}

  return (
    <TierListDetailView
      detail={detail}
      catalogVoices={catalogVoices}
      vote={votes[detail.id] ?? null}
      canVote={canVote}
    />
  )
}
