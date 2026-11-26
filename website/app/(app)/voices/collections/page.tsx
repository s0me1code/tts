import { CollectionsBrowse } from "@/components/collections/collections-browse"
import {
  listMineCollections,
  listPublicCollections,
} from "@/db/collections"
import { getOptionalAccount } from "@/lib/auth"

export default async function Page() {
  const account = await getOptionalAccount()
  const [mine, publicCollections] = await Promise.all([
    account ? listMineCollections(account.id) : Promise.resolve([]),
    listPublicCollections(account?.id ?? null),
  ])

  return (
    <CollectionsBrowse
      mine={mine}
      publicCollections={publicCollections}
      canCreate={Boolean(account)}
    />
  )
}
