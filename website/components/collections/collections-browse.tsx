"use client"

import Link from "next/link"

import {
  createCollectionAction,
  deleteCollectionAction,
  updateCollectionAction,
} from "@/app/collections/actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { CollectionSummary } from "@/db/collections"

function CollectionCard({
  collection,
  canManage,
}: {
  collection: CollectionSummary
  canManage: boolean
}) {
  return (
    <article
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground"
      data-testid={`collection-card-${collection.id}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex flex-col gap-1">
          <Link
            href={`/voices/collections/${collection.id}`}
            className="font-heading text-base font-medium text-foreground hover:underline"
          >
            {collection.name}
          </Link>
          <p className="text-sm text-muted-foreground">
            {collection.voiceCount} voice
            {collection.voiceCount === 1 ? "" : "s"} · {collection.visibility}
            {collection.isFavorites ? " · default" : ""}
          </p>
          {!canManage ? (
            <p className="text-sm text-muted-foreground">
              by {collection.ownerEmail}
            </p>
          ) : null}
        </div>
      </div>

      {canManage ? (
        <form
          action={updateCollectionAction}
          className="flex flex-wrap items-end gap-2"
        >
          <input type="hidden" name="collectionId" value={collection.id} />
          {!collection.isFavorites ? (
            <div className="flex min-w-40 flex-1 flex-col gap-1">
              <Label htmlFor={`name-${collection.id}`}>Name</Label>
              <Input
                id={`name-${collection.id}`}
                name="name"
                defaultValue={collection.name}
              />
            </div>
          ) : null}
          <div className="flex flex-col gap-1">
            <Label htmlFor={`visibility-${collection.id}`}>Visibility</Label>
            <select
              id={`visibility-${collection.id}`}
              name="visibility"
              defaultValue={collection.visibility}
              className="h-9 rounded-4xl border border-border bg-input/30 px-3 text-sm"
            >
              <option value="private">Private</option>
              <option value="public">Public</option>
            </select>
          </div>
          <Button type="submit" variant="outline" size="sm">
            Save
          </Button>
        </form>
      ) : null}

      {canManage && !collection.isFavorites ? (
        <form action={deleteCollectionAction}>
          <input type="hidden" name="collectionId" value={collection.id} />
          <Button type="submit" variant="destructive" size="sm">
            Delete
          </Button>
        </form>
      ) : null}
    </article>
  )
}

export function CollectionsBrowse({
  mine,
  publicCollections,
  canCreate,
}: {
  mine: CollectionSummary[]
  publicCollections: CollectionSummary[]
  canCreate: boolean
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto">
      <header className="flex flex-col gap-2">
        <h1 className="font-heading text-base font-medium text-foreground">
          Voice Collections
        </h1>
        <p className="text-sm text-muted-foreground">
          Group voices into lists. Favorites is created for every account.
        </p>
      </header>

      {canCreate ? (
        <section className="flex flex-col gap-3 rounded-xl border border-border p-4">
          <h2 className="font-heading text-base font-medium">New collection</h2>
          <form
            action={createCollectionAction}
            className="flex flex-wrap items-end gap-3"
          >
            <div className="flex min-w-48 flex-1 flex-col gap-1">
              <Label htmlFor="new-collection-name">Name</Label>
              <Input
                id="new-collection-name"
                name="name"
                required
                placeholder="Audiobook picks"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="new-collection-visibility">Visibility</Label>
              <select
                id="new-collection-visibility"
                name="visibility"
                defaultValue="private"
                className="h-9 rounded-4xl border border-border bg-input/30 px-3 text-sm"
              >
                <option value="private">Private</option>
                <option value="public">Public</option>
              </select>
            </div>
            <Button type="submit">Create</Button>
          </form>
        </section>
      ) : (
        <p className="text-sm text-muted-foreground">
          <Link href="/sign-in" className="underline">
            Sign in
          </Link>{" "}
          to create and manage your collections.
        </p>
      )}

      {mine.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-heading text-base font-medium">Yours</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {mine.map((collection) => (
              <CollectionCard
                key={collection.id}
                collection={collection}
                canManage
              />
            ))}
          </div>
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-base font-medium">Public</h2>
        {publicCollections.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No public collections yet.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {publicCollections.map((collection) => (
              <CollectionCard
                key={collection.id}
                collection={collection}
                canManage={false}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
