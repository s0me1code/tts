import { redirect } from "next/navigation"

import { requireAccount } from "@/lib/auth"

export default async function Page() {
  const account = await requireAccount()
  if (account.favoritesCollectionId) {
    redirect(`/voices/collections/${account.favoritesCollectionId}`)
  }
  redirect("/voices/collections")
}
