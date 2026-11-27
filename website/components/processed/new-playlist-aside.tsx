"use client"

import * as React from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createPlaylist, type HelperPlaylist } from "@/lib/helper"

export function NewPlaylistAside({
  onCreated,
  onClose,
}: {
  onCreated: (playlist: HelperPlaylist) => void | Promise<void>
  onClose: () => void
}) {
  const [name, setName] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState(false)

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="playlist-create-aside">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2 className="font-heading text-base font-medium">New playlist</h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close"
          onClick={onClose}
        >
          <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
        </Button>
      </div>

      <form
        className="flex flex-col gap-3 p-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!name.trim() || saving) return
          setSaving(true)
          setError(null)
          void createPlaylist(name.trim()).then(async (created) => {
            setSaving(false)
            if (!created.ok) {
              setError(created.error)
              return
            }
            await onCreated(created.playlist)
          })
        }}
      >
        <Label htmlFor="new-playlist-name">Name</Label>
        <Input
          id="new-playlist-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Morning queue"
          required
          autoFocus
        />
        <Button type="submit" disabled={saving || !name.trim()}>
          {saving ? "Creating…" : "Create"}
        </Button>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </form>
    </div>
  )
}
