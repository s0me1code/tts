import { TierListsBrowse } from "@/components/tier-lists/tier-lists-browse"
import { canSeeCommunityData } from "@/db/accounts"
import { listMineTierLists, listPublicTierLists } from "@/db/tier-lists"
import { getTierListVoteStates } from "@/db/votes"
import { getOptionalAccount } from "@/lib/auth"

export default async function Page() {
  const account = await getOptionalAccount()
  const canVote = canSeeCommunityData(account?.communitySharing)
  const [mine, publicLists] = await Promise.all([
    account ? listMineTierLists(account.id) : Promise.resolve([]),
    listPublicTierLists(account?.id ?? null),
  ])

  const voteIds = [
    ...mine.filter((item) => item.visibility === "public").map((item) => item.id),
    ...publicLists.map((item) => item.id),
  ]

  const votesById = canVote
    ? await getTierListVoteStates(
        voteIds,
        account?.id ?? null,
        account?.communitySharing ?? null
      )
    : {}

  return (
    <TierListsBrowse
      mine={mine}
      publicLists={publicLists}
      votesById={votesById}
      canVote={canVote}
    />
  )
}
