import { BrowseVoices } from "@/components/browse/browse-voices"
import { canSeeCommunityData } from "@/db/accounts"
import {
  listCollectionsForPicker,
  listMembershipByVoiceId,
} from "@/db/collections"
import { getVoiceVoteStates } from "@/db/votes"
import {
  listVoiceCards,
  listVoiceInstallInfo,
  seedKokoroCatalog,
  seedQwenCatalog,
} from "@/db/voices"
import { getOptionalAccount } from "@/lib/auth"

export default async function Page() {
  await seedKokoroCatalog()
  await seedQwenCatalog()
  const account = await getOptionalAccount()
  const [voices, installInfos] = await Promise.all([
    listVoiceCards(),
    listVoiceInstallInfo(),
  ])
  const installByVoiceId = Object.fromEntries(
    installInfos.map((info) => [info.id, info])
  )

  const canVote = canSeeCommunityData(account?.communitySharing)
  const [picker, membershipByVoiceId, votesByVoiceId] = await Promise.all([
    account
      ? listCollectionsForPicker(account.id)
      : Promise.resolve([]),
    account ? listMembershipByVoiceId(account.id) : Promise.resolve({}),
    canVote
      ? getVoiceVoteStates(
          voices.map((voice) => voice.id),
          account?.id ?? null,
          account?.communitySharing ?? null
        )
      : Promise.resolve({}),
  ])

  const collections = picker.map(({ id, name, isFavorites }) => ({
    id,
    name,
    isFavorites,
  }))

  return (
    <BrowseVoices
      voices={voices}
      installByVoiceId={installByVoiceId}
      signedIn={Boolean(account)}
      collections={collections}
      membershipByVoiceId={membershipByVoiceId}
      votesByVoiceId={votesByVoiceId}
      canVote={canVote}
    />
  )
}
