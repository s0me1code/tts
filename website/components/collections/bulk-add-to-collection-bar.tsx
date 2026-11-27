"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { setVoicesInCollectionAction } from "@/app/collections/actions"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export function BulkAddToCollectionBar({
  voiceIds,
  filteredCount,
  allFilteredSelected,
  collections,
  onSelectAll,
  onClear,
}: {
  voiceIds: string[]
  filteredCount: number
  allFilteredSelected: boolean
  collections: Array<{ id: string; name: string; isFavorites: boolean }>
  onSelectAll: () => void
  onClear: () => void
}) {
  const router = useRouter()
  const favorites = collections.find((item) => item.isFavorites)
  const [collectionId, setCollectionId] = React.useState<string | null>(
    () => favorites?.id ?? collections[0]?.id ?? null
  )
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (
      collectionId &&
      collections.some((item) => item.id === collectionId)
    ) {
      return
    }
    setCollectionId(favorites?.id ?? collections[0]?.id ?? null)
  }, [collectionId, collections, favorites?.id])

  if (filteredCount === 0 || collections.length === 0) return null

  const selectedName =
    collections.find((item) => item.id === collectionId)?.name ?? "Collection"
  const hasSelection = voiceIds.length > 0

  async function addSelected() {
    if (!collectionId || pending || voiceIds.length === 0) return
    setPending(true)
    setError(null)
    try {
      await setVoicesInCollectionAction({
        collectionId,
        voiceIds,
        included: true,
      })
      onClear()
      router.refresh()
    } catch {
      setError("Could not add voices. Try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <div
      className="sticky bottom-0 z-[3] flex flex-wrap items-center gap-3 border-t border-border bg-background/95 px-1 py-3 backdrop-blur-sm"
      data-testid="bulk-add-to-collection"
    >
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={allFilteredSelected ? onClear : onSelectAll}
        data-testid="bulk-select-all"
      >
        {allFilteredSelected ? "Deselect all" : "Select all"}
      </Button>
      <p className="text-sm text-foreground" data-testid="bulk-add-count">
        {voiceIds.length} of {filteredCount} selected
      </p>
      {hasSelection ? (
        <>
          <Select
            value={collectionId}
            onValueChange={(next) => {
              if (next == null) return
              setCollectionId(String(next))
            }}
          >
            <SelectTrigger
              size="sm"
              aria-label="Target collection"
              data-testid="bulk-add-collection-select"
              className="min-w-44 rounded-lg"
            >
              <SelectValue placeholder="Choose collection">
                {selectedName}
              </SelectValue>
            </SelectTrigger>
            <SelectContent align="start" alignItemWithTrigger={false}>
              {collections.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            size="sm"
            disabled={pending || !collectionId}
            onClick={() => void addSelected()}
            data-testid="bulk-add-submit"
          >
            {pending ? "Adding…" : "Add to collection"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={onClear}
            data-testid="bulk-add-clear"
          >
            Clear
          </Button>
        </>
      ) : null}
      {error ? (
        <p className="w-full text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
