"use client"

import {
  deleteTierListAction,
  updateTierListAction,
} from "@/app/tier-lists/actions"
import { useSetBreadcrumbPage } from "@/components/breadcrumb-page"
import { TierListEditor } from "@/components/tier-lists/tier-board"
import { VoteButton } from "@/components/votes/vote-button"
import { Button } from "@/components/ui/button"
import type { TierListDetail } from "@/db/tier-lists"
import type { VoteState } from "@/db/votes"
import type { VoiceCard } from "@/db/voice-types"

export function TierListDetailView({
  detail,
  catalogVoices,
  vote,
  canVote,
}: {
  detail: TierListDetail
  catalogVoices: VoiceCard[]
  vote: VoteState | null
  canVote: boolean
}) {
  useSetBreadcrumbPage(detail.name)

  const voicesById = {
    ...Object.fromEntries(catalogVoices.map((voice) => [voice.id, voice])),
    ...detail.voicesById,
  }
  const voices = Object.values(voicesById)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-base font-medium text-foreground">
            {detail.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            {detail.visibility} · by {detail.ownerEmail}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {detail.visibility === "public" ? (
            <VoteButton
              target="tier-list"
              targetId={detail.id}
              initial={vote}
              canVote={canVote}
            />
          ) : null}
          {detail.isOwner ? (
            <form action={deleteTierListAction}>
              <input type="hidden" name="tierListId" value={detail.id} />
              <Button type="submit" variant="destructive" size="sm">
                Delete
              </Button>
            </form>
          ) : null}
        </div>
      </header>

      <TierListEditor
        voices={voices}
        initialBoard={detail.board}
        initialName={detail.name}
        initialVisibility={detail.visibility}
        readOnly={!detail.isOwner}
        savingLabel="Save changes"
        onSave={
          detail.isOwner
            ? async (input) => {
                await updateTierListAction({
                  tierListId: detail.id,
                  ...input,
                })
              }
            : undefined
        }
      />
    </div>
  )
}
