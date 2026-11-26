"use server"

import { revalidatePath } from "next/cache"

import { canSeeCommunityData } from "@/db/accounts"
import { toggleTierListVote, toggleVoiceVote } from "@/db/votes"
import { requireAccount } from "@/lib/auth"

export async function toggleVoiceVoteAction(voiceId: string) {
  const account = await requireAccount()
  if (!canSeeCommunityData(account.communitySharing)) {
    throw new Error("community sharing approval required to vote")
  }
  const state = await toggleVoiceVote({
    voiceId,
    accountId: account.id,
    sharing: account.communitySharing,
  })
  revalidatePath("/")
  return state
}

export async function toggleTierListVoteAction(tierListId: string) {
  const account = await requireAccount()
  if (!canSeeCommunityData(account.communitySharing)) {
    throw new Error("community sharing approval required to vote")
  }
  const state = await toggleTierListVote({
    tierListId,
    accountId: account.id,
    sharing: account.communitySharing,
  })
  revalidatePath("/voices/tier-lists")
  revalidatePath(`/voices/tier-lists/${tierListId}`)
  return state
}
