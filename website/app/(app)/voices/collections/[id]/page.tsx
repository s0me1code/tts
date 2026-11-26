import { notFound } from "next/navigation"

import { CollectionDetailView } from "@/components/collections/collection-detail"
import { getCollectionForViewer } from "@/db/collections"
import { getOptionalAccount } from "@/lib/auth"

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const account = await getOptionalAccount()
  const collection = await getCollectionForViewer(id, account?.id ?? null)
  if (!collection) notFound()

  return (
    <CollectionDetailView
      collection={collection}
      isOwner={account?.id === collection.accountId}
    />
  )
}
