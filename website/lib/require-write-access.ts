import type { Account } from "@/db/schema"
import { requireAccount } from "@/lib/auth"

export async function requireWriteAccess(): Promise<Account> {
  return requireAccount()
}

export function needsSharingPrompt(account: Account): boolean {
  return account.communitySharing === "pending"
}

export async function requireWriteAccessOrPrompt(): Promise<
  { account: Account; prompt: true } | { account: Account; prompt: false }
> {
  const account = await requireWriteAccess()
  if (needsSharingPrompt(account)) {
    return { account, prompt: true }
  }
  return { account, prompt: false }
}
