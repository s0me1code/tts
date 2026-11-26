"use client"

import {
  deleteCollectionAction,
  removeVoiceFromCollectionAction,
  updateCollectionAction,
} from "@/app/collections/actions"
import { useSetBreadcrumbPage } from "@/components/breadcrumb-page"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { CollectionDetail } from "@/db/collections"

export function CollectionDetailView({
  collection,
  isOwner,
}: {
  collection: CollectionDetail
  isOwner: boolean
}) {
  useSetBreadcrumbPage(collection.name)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto">
      <header className="flex flex-col gap-2">
        <h1 className="font-heading text-base font-medium text-foreground">
          {collection.name}
        </h1>
        <p className="text-sm text-muted-foreground">
          {collection.voiceCount} voice
          {collection.voiceCount === 1 ? "" : "s"} · {collection.visibility}
          {collection.isFavorites ? " · default" : ""}
          {!isOwner ? ` · by ${collection.ownerEmail}` : ""}
        </p>
      </header>

      {isOwner ? (
        <section className="flex flex-col gap-3 rounded-xl border border-border p-4">
          <form
            action={updateCollectionAction}
            className="flex flex-wrap items-end gap-3"
          >
            <input type="hidden" name="collectionId" value={collection.id} />
            {!collection.isFavorites ? (
              <div className="flex min-w-48 flex-1 flex-col gap-1">
                <Label htmlFor="collection-name">Name</Label>
                <Input
                  id="collection-name"
                  name="name"
                  defaultValue={collection.name}
                />
              </div>
            ) : null}
            <div className="flex flex-col gap-1">
              <Label htmlFor="collection-visibility">Visibility</Label>
              <select
                id="collection-visibility"
                name="visibility"
                defaultValue={collection.visibility}
                className="h-9 rounded-4xl border border-border bg-input/30 px-3 text-sm"
              >
                <option value="private">Private</option>
                <option value="public">Public</option>
              </select>
            </div>
            <Button type="submit" variant="outline">
              Save
            </Button>
          </form>
          {!collection.isFavorites ? (
            <form action={deleteCollectionAction}>
              <input type="hidden" name="collectionId" value={collection.id} />
              <Button type="submit" variant="destructive" size="sm">
                Delete collection
              </Button>
            </form>
          ) : null}
        </section>
      ) : null}

      {collection.voices.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No voices in this collection yet.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {collection.voices.map((voice) => (
            <li
              key={voice.id}
              className="flex flex-col gap-2 rounded-xl border border-border p-4"
              data-testid={`collection-voice-${voice.engineVoiceId}`}
            >
              <div>
                <p className="font-heading text-base font-medium">
                  {voice.name}
                </p>
                <p className="text-sm text-muted-foreground">{voice.modelName}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {voice.tags.join(" · ")}
                </p>
              </div>
              {isOwner ? (
                <form action={removeVoiceFromCollectionAction}>
                  <input
                    type="hidden"
                    name="collectionId"
                    value={collection.id}
                  />
                  <input type="hidden" name="voiceId" value={voice.id} />
                  <Button type="submit" variant="outline" size="sm">
                    Remove
                  </Button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
