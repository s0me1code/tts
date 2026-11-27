import { KitchenBoard } from "@/components/kitchen/kitchen-board"
import {
  listCollectionsForPicker,
  listMembershipByVoiceId,
} from "@/db/collections"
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

  const [picker, membershipByVoiceId] = await Promise.all([
    account
      ? listCollectionsForPicker(account.id)
      : Promise.resolve([]),
    account ? listMembershipByVoiceId(account.id) : Promise.resolve({}),
  ])

  const collections = picker.map(({ id, name, isFavorites }) => ({
    id,
    name,
    isFavorites,
  }))

  return (
    <KitchenBoard
      voices={voices}
      installByVoiceId={installByVoiceId}
      collections={collections}
      membershipByVoiceId={membershipByVoiceId}
    />
  )
}
