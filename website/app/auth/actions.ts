"use server"

import { signOut } from "@workos-inc/authkit-nextjs"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

import { setCommunitySharing } from "@/db/accounts"
import { requireAccount } from "@/lib/auth"

export async function signOutAction() {
  await signOut({ returnTo: "http://localhost:3000/" })
}

export async function approveCommunitySharingAction() {
  const account = await requireAccount()
  await setCommunitySharing(account.workosUserId, "approved")
  revalidatePath("/", "layout")
  redirect("/account")
}

export async function declineCommunitySharingAction() {
  const account = await requireAccount()
  await setCommunitySharing(account.workosUserId, "declined")
  revalidatePath("/", "layout")
  redirect("/account")
}
