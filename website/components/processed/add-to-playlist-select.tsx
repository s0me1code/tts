"use client"

import * as React from "react"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { HelperPlaylist } from "@/lib/helper"

const NEW_PLAYLIST = "__new__"

export function AddToPlaylistSelect({
  playlists,
  onAdd,
  onCreateNew,
  size = "sm",
}: {
  playlists: HelperPlaylist[]
  onAdd: (playlistId: string) => void
  onCreateNew: () => void
  size?: "sm" | "default"
}) {
  const [value, setValue] = React.useState<string | null>(null)

  return (
    <Select
      value={value}
      onValueChange={(next) => {
        setValue(null)
        if (next == null) return
        const id = String(next)
        if (id === NEW_PLAYLIST) onCreateNew()
        else onAdd(id)
      }}
    >
      <SelectTrigger
        size={size}
        aria-label="Add to playlist"
        className="max-w-full"
        onClick={(event) => event.stopPropagation()}
      >
        <SelectValue placeholder="Add to playlist" />
      </SelectTrigger>
      <SelectContent
        align="start"
        alignItemWithTrigger={false}
        className="min-w-48"
      >
        {playlists.map((playlist) => (
          <SelectItem key={playlist.id} value={playlist.id}>
            {playlist.name}
          </SelectItem>
        ))}
        <SelectItem value={NEW_PLAYLIST}>New playlist…</SelectItem>
      </SelectContent>
    </Select>
  )
}
