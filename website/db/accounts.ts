import { eq } from "drizzle-orm"

import { db } from "./index"
import {
  accounts,
  collections,
  type Account,
  type CommunitySharing,
} from "./schema"

export type UpsertAccountInput = {
  workosUserId: string
  email: string
}

const FAVORITES_NAME = "Favorites"

async function ensureFavoritesCollection(account: Account): Promise<Account> {
  if (account.favoritesCollectionId) {
    return account
  }

  const database = db()
  return database.transaction(async (tx) => {
    const [fresh] = await tx
      .select()
      .from(accounts)
      .where(eq(accounts.id, account.id))
      .limit(1)

    if (!fresh) {
      throw new Error("account not found")
    }
    if (fresh.favoritesCollectionId) {
      return fresh
    }

    const [collection] = await tx
      .insert(collections)
      .values({
        accountId: fresh.id,
        name: FAVORITES_NAME,
        visibility: "private",
      })
      .returning()

    if (!collection) {
      throw new Error("failed to create favorites collection")
    }

    const [updated] = await tx
      .update(accounts)
      .set({
        favoritesCollectionId: collection.id,
        updatedAt: new Date(),
      })
      .where(eq(accounts.id, fresh.id))
      .returning()

    if (!updated) {
      throw new Error("failed to attach favorites collection")
    }
    return updated
  })
}

export async function upsertAccountFromWorkos(
  input: UpsertAccountInput
): Promise<Account> {
  const database = db()
  const [row] = await database
    .insert(accounts)
    .values({
      workosUserId: input.workosUserId,
      email: input.email,
      communitySharing: "pending",
    })
    .onConflictDoUpdate({
      target: accounts.workosUserId,
      set: {
        email: input.email,
        updatedAt: new Date(),
      },
    })
    .returning()

  if (!row) {
    throw new Error("failed to upsert account")
  }
  return ensureFavoritesCollection(row)
}

export async function getAccountByWorkosUserId(
  workosUserId: string
): Promise<Account | null> {
  const [row] = await db()
    .select()
    .from(accounts)
    .where(eq(accounts.workosUserId, workosUserId))
    .limit(1)
  if (!row) {
    return null
  }
  return ensureFavoritesCollection(row)
}

export function canSeeCommunityData(
  sharing: CommunitySharing | null | undefined
): boolean {
  return sharing === "approved"
}

export async function setCommunitySharing(
  workosUserId: string,
  next: Exclude<CommunitySharing, "pending">
): Promise<Account> {
  const current = await getAccountByWorkosUserId(workosUserId)
  if (!current) {
    throw new Error("account not found")
  }

  if (current.communitySharing === "approved" && next === "declined") {
    throw new Error("approved sharing cannot return to declined")
  }

  const [row] = await db()
    .update(accounts)
    .set({
      communitySharing: next,
      updatedAt: new Date(),
    })
    .where(eq(accounts.workosUserId, workosUserId))
    .returning()

  if (!row) {
    throw new Error("failed to update community sharing")
  }
  return row
}
