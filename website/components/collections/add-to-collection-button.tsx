"use client"

import * as React from "react"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import { BookmarkAdd01Icon } from "@hugeicons/core-free-icons"

import { setVoiceInCollectionAction } from "@/app/collections/actions"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

export type CollectionPickerItem = {
  id: string
  name: string
  isFavorites: boolean
  hasVoice: boolean
}

export function AddToCollectionButton({
  voiceId,
  testId,
  signedIn,
  collections,
  className,
  stopCardSelect,
}: {
  voiceId: string
  testId?: string
  signedIn: boolean
  collections: CollectionPickerItem[]
  className?: string
  stopCardSelect?: boolean
}) {
  const triggerTestId = testId ?? `add-to-collection-${voiceId}`
  const [open, setOpen] = React.useState(false)
  const [optimistic, setOptimistic] = React.useState<
    CollectionPickerItem[] | null
  >(null)
  const [pendingId, setPendingId] = React.useState<string | null>(null)
  const items = optimistic ?? collections

  if (!signedIn) {
    return (
      <Button
        type="button"
        variant="secondary"
        size="icon-sm"
        className={className}
        nativeButton={false}
        render={<Link href="/sign-in" />}
        aria-label="Sign in to add to a collection"
        onClick={(event) => {
          if (stopCardSelect) event.stopPropagation()
        }}
      >
        <HugeiconsIcon icon={BookmarkAdd01Icon} strokeWidth={2} />
      </Button>
    )
  }

  async function toggle(collectionId: string, included: boolean) {
    setPendingId(collectionId)
    const base = optimistic ?? collections
    setOptimistic(
      base.map((item) =>
        item.id === collectionId ? { ...item, hasVoice: included } : item
      )
    )
    try {
      await setVoiceInCollectionAction({
        collectionId,
        voiceId,
        included,
      })
    } catch {
      setOptimistic(collections)
    } finally {
      setPendingId(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            className={className}
            aria-label="Add to collection"
            data-testid={triggerTestId}
            onClick={(event) => {
              if (stopCardSelect) event.stopPropagation()
            }}
          />
        }
      >
        <HugeiconsIcon icon={BookmarkAdd01Icon} strokeWidth={2} />
      </DialogTrigger>
      <DialogContent
        onClick={(event) => event.stopPropagation()}
        data-testid="add-to-collection-dialog"
      >
        <DialogHeader>
          <DialogTitle>Add to collection</DialogTitle>
          <DialogDescription>
            Favorites is your default collection. Toggle any list below.
          </DialogDescription>
        </DialogHeader>
        <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                disabled={pendingId === item.id}
                onClick={() => void toggle(item.id, !item.hasVoice)}
                className={cn(
                  "flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-sm transition-colors",
                  item.hasVoice
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border hover:bg-muted/60"
                )}
                data-testid={`collection-toggle-${item.id}`}
              >
                <span>
                  {item.name}
                  {item.isFavorites ? " (default)" : ""}
                </span>
                <span className="text-muted-foreground">
                  {item.hasVoice ? "Added" : "Add"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
