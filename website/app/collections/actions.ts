"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

import {
  createCollection,
  deleteCollection,
  setVoiceInCollection,
  setVoicesInCollection,
  updateCollection,
} from "@/db/collections"
import type { Visibility } from "@/db/schema"
import { requireAccount } from "@/lib/auth"

function revalidateCollections(collectionId?: string) {
  revalidatePath("/voices/collections")
  revalidatePath("/")
  if (collectionId) {
    revalidatePath(`/voices/collections/${collectionId}`)
  }
}

export async function createCollectionAction(formData: FormData) {
  const account = await requireAccount()

  const name = String(formData.get("name") ?? "")
  const visibility = (String(formData.get("visibility") ?? "private") ===
  "public"
    ? "public"
    : "private") as Visibility

  const collection = await createCollection({
    accountId: account.id,
    name,
    visibility,
  })
  revalidateCollections(collection.id)
  redirect(`/voices/collections/${collection.id}`)
}

export async function updateCollectionAction(formData: FormData) {
  const account = await requireAccount()
  const collectionId = String(formData.get("collectionId") ?? "")
  const nameRaw = formData.get("name")
  const visibilityRaw = formData.get("visibility")

  await updateCollection({
    collectionId,
    accountId: account.id,
    name: nameRaw == null ? undefined : String(nameRaw),
    visibility:
      visibilityRaw == null
        ? undefined
        : String(visibilityRaw) === "public"
          ? "public"
          : "private",
  })
  revalidateCollections(collectionId)
}

export async function deleteCollectionAction(formData: FormData) {
  const account = await requireAccount()
  const collectionId = String(formData.get("collectionId") ?? "")
  await deleteCollection({ collectionId, accountId: account.id })
  revalidateCollections()
  redirect("/voices/collections")
}

export async function setVoiceInCollectionAction(input: {
  collectionId: string
  voiceId: string
  included: boolean
}) {
  const account = await requireAccount()
  await setVoiceInCollection({
    accountId: account.id,
    collectionId: input.collectionId,
    voiceId: input.voiceId,
    included: input.included,
  })
  revalidateCollections(input.collectionId)
  return { ok: true as const }
}

export async function setVoicesInCollectionAction(input: {
  collectionId: string
  voiceIds: string[]
  included: boolean
}) {
  const account = await requireAccount()
  await setVoicesInCollection({
    accountId: account.id,
    collectionId: input.collectionId,
    voiceIds: input.voiceIds,
    included: input.included,
  })
  revalidateCollections(input.collectionId)
  return { ok: true as const }
}

export async function removeVoiceFromCollectionAction(formData: FormData) {
  const account = await requireAccount()
  const collectionId = String(formData.get("collectionId") ?? "")
  const voiceId = String(formData.get("voiceId") ?? "")
  await setVoiceInCollection({
    accountId: account.id,
    collectionId,
    voiceId,
    included: false,
  })
  revalidateCollections(collectionId)
}
