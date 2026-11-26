"use client"

import Link from "next/link"

import { VoteButton } from "@/components/votes/vote-button"
import type { TierListSummary } from "@/db/tier-lists"
import type { VoteState } from "@/db/votes"

function TierListCard({
  tierList,
  vote,
  canVote,
}: {
  tierList: TierListSummary
  vote: VoteState | null
  canVote: boolean
}) {
  return (
    <article
      className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4"
      data-testid={`tier-list-card-${tierList.id}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            href={`/voices/tier-lists/${tierList.id}`}
            className="font-heading text-base font-medium hover:underline"
          >
            {tierList.name}
          </Link>
          <p className="text-sm text-muted-foreground">
            {tierList.entryCount} voice
            {tierList.entryCount === 1 ? "" : "s"} · {tierList.visibility} · by{" "}
            {tierList.ownerEmail}
          </p>
        </div>
        {tierList.visibility === "public" ? (
          <VoteButton
            target="tier-list"
            targetId={tierList.id}
            initial={vote}
            canVote={canVote}
          />
        ) : null}
      </div>
    </article>
  )
}

export function TierListsBrowse({
  mine,
  publicLists,
  votesById,
  canVote,
}: {
  mine: TierListSummary[]
  publicLists: TierListSummary[]
  votesById: Record<string, VoteState>
  canVote: boolean
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-heading text-base font-medium text-foreground">
            Browse Tier Lists
          </h1>
          <Link
            href="/voices/tier-lists/new"
            className="text-sm font-medium underline"
            data-testid="create-tier-list"
          >
            New tier list
          </Link>
        </div>
        <p className="text-sm text-muted-foreground">
          Public community rankings and your own lists.
        </p>
      </header>

      {mine.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-heading text-base font-medium">Yours</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {mine.map((tierList) => (
              <TierListCard
                key={tierList.id}
                tierList={tierList}
                vote={votesById[tierList.id] ?? null}
                canVote={canVote}
              />
            ))}
          </div>
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-base font-medium">Public</h2>
        {publicLists.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No public tier lists yet.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {publicLists.map((tierList) => (
              <TierListCard
                key={tierList.id}
                tierList={tierList}
                vote={votesById[tierList.id] ?? null}
                canVote={canVote}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
