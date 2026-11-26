"use client"

import { createTierListAction } from "@/app/tier-lists/actions"
import { useSetBreadcrumbPage } from "@/components/breadcrumb-page"
import { TierListEditor } from "@/components/tier-lists/tier-board"
import type { VoiceCard } from "@/db/voice-types"

export function CreateTierList({ voices }: { voices: VoiceCard[] }) {
  useSetBreadcrumbPage("new")

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
      <header>
        <h1 className="font-heading text-base font-medium text-foreground">
          new
        </h1>
        <p className="text-sm text-muted-foreground">
          Rank voices into S–F tiers. Unranked is staging only. Save to keep
          this list.
        </p>
      </header>
      <TierListEditor
        voices={voices}
        savingLabel="Save tier list"
        onSave={async (input) => {
          await createTierListAction(input)
        }}
      />
    </div>
  )
}
