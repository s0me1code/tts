"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

import {
  createTierList,
  deleteTierList,
  updateTierList,
} from "@/db/tier-lists"
import type { Visibility } from "@/db/schema"
import type { TierBoard } from "@/lib/tier-list"
import { requireAccount } from "@/lib/auth"
import { requireWriteAccessOrPrompt } from "@/lib/require-write-access"

function revalidateTierLists(tierListId?: string) {
  revalidatePath("/voices/tier-lists")
  if (tierListId) {
    revalidatePath(`/voices/tier-lists/${tierListId}`)
  }
}

export async function createTierListAction(input: {
  name: string
  visibility: Visibility
  board: TierBoard
}) {
  const { account, prompt } = await requireWriteAccessOrPrompt()
  if (prompt) redirect("/voices/tier-lists/new")

  const tierList = await createTierList({
    accountId: account.id,
    name: input.name,
    visibility: input.visibility,
    board: input.board,
  })
  revalidateTierLists(tierList.id)
  redirect(`/voices/tier-lists/${tierList.id}`)
}

export async function updateTierListAction(input: {
  tierListId: string
  name: string
  visibility: Visibility
  board: TierBoard
}) {
  const account = await requireAccount()
  await updateTierList({
    tierListId: input.tierListId,
    accountId: account.id,
    name: input.name,
    visibility: input.visibility,
    board: input.board,
  })
  revalidateTierLists(input.tierListId)
  return { ok: true as const }
}

export async function deleteTierListAction(formData: FormData) {
  const account = await requireAccount()
  const tierListId = String(formData.get("tierListId") ?? "")
  await deleteTierList({ tierListId, accountId: account.id })
  revalidateTierLists()
  redirect("/voices/tier-lists")
}
