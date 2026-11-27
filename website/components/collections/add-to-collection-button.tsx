"use client"

import * as React from "react"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import { BookmarkAdd01Icon, BookmarkCheck01Icon } from "@hugeicons/core-free-icons"

import { setVoiceInCollectionAction } from "@/app/collections/actions"
import { Button } from "@/components/ui/button"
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
  const favorites = collections.find((item) => item.isFavorites) ?? null
  const [inFavorites, setInFavorites] = React.useState(
    () => favorites?.hasVoice ?? false
  )
  const [pending, setPending] = React.useState(false)

  React.useEffect(() => {
    setInFavorites(favorites?.hasVoice ?? false)
  }, [favorites?.hasVoice, favorites?.id])

  if (!signedIn) {
    return (
      <Button
        type="button"
        variant="secondary"
        size="icon-sm"
        className={className}
        nativeButton={false}
        render={<Link href="/sign-in" />}
        aria-label="Sign in to save to Favorites"
        onClick={(event) => {
          if (stopCardSelect) event.stopPropagation()
        }}
      >
        <HugeiconsIcon icon={BookmarkAdd01Icon} strokeWidth={2} />
      </Button>
    )
  }

  if (!favorites) {
    return null
  }

  async function toggleFavorites(event: React.MouseEvent) {
    if (stopCardSelect) event.stopPropagation()
    if (!favorites || pending) return
    const next = !inFavorites
    setPending(true)
    setInFavorites(next)
    try {
      await setVoiceInCollectionAction({
        collectionId: favorites.id,
        voiceId,
        included: next,
      })
    } catch {
      setInFavorites(!next)
    } finally {
      setPending(false)
    }
  }

  return (
    <Button
      type="button"
      variant="secondary"
      size="icon-sm"
      className={cn(className, inFavorites && "bg-white text-foreground")}
      aria-label={inFavorites ? "Remove from Favorites" : "Save to Favorites"}
      aria-pressed={inFavorites}
      data-testid={triggerTestId}
      disabled={pending}
      onClick={(event) => void toggleFavorites(event)}
    >
      <HugeiconsIcon
        icon={inFavorites ? BookmarkCheck01Icon : BookmarkAdd01Icon}
        strokeWidth={2}
      />
    </Button>
  )
}
