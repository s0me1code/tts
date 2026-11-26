import { withAuth } from "@workos-inc/authkit-nextjs"
import { redirect } from "next/navigation"

import {
  getAccountByWorkosUserId,
  upsertAccountFromWorkos,
} from "@/db/accounts"
import type { Account } from "@/db/schema"

export async function requireAccount(): Promise<Account> {
  const { user } = await withAuth({ ensureSignedIn: true })
  if (!user) {
    redirect("/sign-in")
  }

  const existing = await getAccountByWorkosUserId(user.id)
  if (existing) {
    return existing
  }

  return upsertAccountFromWorkos({
    workosUserId: user.id,
    email: user.email,
  })
}

export async function getOptionalAccount(): Promise<Account | null> {
  const { user } = await withAuth()
  if (!user) {
    return null
  }

  const existing = await getAccountByWorkosUserId(user.id)
  if (existing) {
    return existing
  }

  return upsertAccountFromWorkos({
    workosUserId: user.id,
    email: user.email,
  })
}

export type { Account }
export { canSeeCommunityData } from "@/db/accounts"
