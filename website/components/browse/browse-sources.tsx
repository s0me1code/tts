"use client"

import * as React from "react"

import { SourceEditorAside } from "@/components/browse/source-editor-aside"
import { useSetInsetAside } from "@/components/inset-aside"
import { SavedPickAside } from "@/components/kitchen/saved-pick-aside"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  BUILTIN_SOURCES,
  familyLabel,
  isBuiltinOverridden,
  languagesLabel,
  listSources,
  loadSavedPicks,
  loadUserSources,
  picksForSource,
  saveSavedPicks,
  saveUserSources,
  websiteOf,
  type ContentSource,
  type SavedPick,
  type SourceStatus,
} from "@/lib/sources"
import { cn } from "@/lib/utils"

type AsideMode =
  | { kind: "add" }
  | { kind: "edit"; id: string }
  | { kind: "pick"; sourceId: string }
  | null

function statusLabel(status: SourceStatus): string {
  switch (status) {
    case "working":
      return "Working"
    case "broken":
      return "Broken"
    case "wip":
      return "WIP"
  }
}

function StatusBadge({ status }: { status: SourceStatus }) {
  return (
    <span
      data-testid={`source-status-${status}`}
      className={cn(
        "rounded-md px-2 py-0.5 text-xs font-medium ring-1",
        status === "working" &&
          "bg-emerald-500/10 text-emerald-700 ring-emerald-500/30 dark:text-emerald-400",
        status === "broken" &&
          "bg-destructive/10 text-destructive ring-destructive/30",
        status === "wip" &&
          "bg-amber-500/10 text-amber-800 ring-amber-500/30 dark:text-amber-400"
      )}
    >
      {statusLabel(status)}
    </span>
  )
}

export function BrowseSources() {
  const setAside = useSetInsetAside()
  const [userSources, setUserSources] = React.useState<ContentSource[]>([])
  const [savedPicks, setSavedPicks] = React.useState<SavedPick[]>([])
  const [hydrated, setHydrated] = React.useState(false)
  const [search, setSearch] = React.useState("")
  const [asideMode, setAsideMode] = React.useState<AsideMode>(null)
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({})

  React.useEffect(() => {
    setUserSources(loadUserSources())
    setSavedPicks(loadSavedPicks())
    setHydrated(true)
  }, [])

  const sources = React.useMemo(() => listSources(userSources), [userSources])

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return sources
    return sources.filter((source) => {
      const siteMatch =
        source.name.toLowerCase().includes(q) ||
        websiteOf(source).toLowerCase().includes(q) ||
        source.summary.toLowerCase().includes(q) ||
        source.id.includes(q) ||
        familyLabel(source.adapter.family).toLowerCase().includes(q)
      if (siteMatch) return true
      return picksForSource(savedPicks, source.id).some(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.novelKey.toLowerCase().includes(q)
      )
    })
  }, [search, sources, savedPicks])

  const editingSource = React.useMemo(() => {
    if (asideMode?.kind !== "edit") return null
    return sources.find((s) => s.id === asideMode.id) ?? null
  }, [asideMode, sources])

  const pickSite = React.useMemo(() => {
    if (asideMode?.kind !== "pick") return null
    return sources.find((s) => s.id === asideMode.sourceId) ?? null
  }, [asideMode, sources])

  React.useEffect(() => {
    if (asideMode?.kind === "edit" && !editingSource) {
      setAsideMode(null)
    }
    if (asideMode?.kind === "pick" && !pickSite) {
      setAsideMode(null)
    }
  }, [asideMode, editingSource, pickSite])

  const persist = React.useCallback(
    (updater: (prev: ContentSource[]) => ContentSource[]) => {
      setUserSources((prev) => {
        const next = updater(prev)
        saveUserSources(next)
        return next
      })
    },
    []
  )

  const persistPicks = React.useCallback(
    (updater: (prev: SavedPick[]) => SavedPick[]) => {
      setSavedPicks((prev) => {
        const next = updater(prev)
        saveSavedPicks(next)
        return next
      })
    },
    []
  )

  const handleSave = React.useCallback(
    (source: ContentSource) => {
      persist((prev) => [...prev.filter((s) => s.id !== source.id), source])
    },
    [persist]
  )

  function handleRemove(id: string) {
    if (asideMode?.kind === "edit" && asideMode.id === id) {
      setAsideMode(null)
    }
    persist((prev) => prev.filter((s) => s.id !== id))
    persistPicks((prev) => prev.filter((p) => p.sourceId !== id))
  }

  function handleResetBuiltin(id: string) {
    if (asideMode?.kind === "edit" && asideMode.id === id) {
      setAsideMode(null)
    }
    persist((prev) => prev.filter((s) => s.id !== id))
  }

  function handleRemovePick(id: string) {
    persistPicks((prev) => prev.filter((p) => p.id !== id))
  }

  React.useEffect(() => {
    if (!asideMode) {
      setAside(null)
      return
    }

    if (asideMode.kind === "pick") {
      if (!pickSite) {
        setAside(null)
        return
      }
      setAside(
        <SavedPickAside
          key={`pick-${pickSite.id}`}
          site={pickSite}
          onClose={() => setAsideMode(null)}
          onSaved={(pick) => {
            persistPicks((prev) => [
              ...prev.filter((p) => p.id !== pick.id),
              pick,
            ])
            setAsideMode(null)
          }}
        />
      )
      return () => setAside(null)
    }

    if (asideMode.kind === "edit" && !editingSource) {
      setAside(null)
      return
    }

    setAside(
      <SourceEditorAside
        key={asideMode.kind === "add" ? "add" : asideMode.id}
        editing={asideMode.kind === "edit" ? editingSource : null}
        onClose={() => setAsideMode(null)}
        onSave={handleSave}
      />
    )

    return () => setAside(null)
  }, [
    asideMode,
    editingSource,
    pickSite,
    handleSave,
    persistPicks,
    setAside,
  ])

  return (
    <div className="flex flex-col gap-4" data-testid="browse-sources">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-base font-medium text-foreground">
            Sources
          </h1>
          <p className="max-w-xl text-xs text-muted-foreground">
            Site adapters hold search and chapter contracts. Saved picks are
            novels under a site — Kitchen processes chapters x–y against them.
          </p>
        </div>
        <Button
          type="button"
          data-testid="sources-add-open"
          onClick={() => setAsideMode({ kind: "add" })}
        >
          Add source
        </Button>
      </div>

      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Filter sites & picks…"
        aria-label="Filter sources"
        data-testid="sources-search"
        className="max-w-sm"
      />

      <ul className="divide-y divide-border rounded-lg border border-border">
        {!hydrated ? (
          <li className="px-4 py-8 text-center text-sm text-muted-foreground">
            Loading sources…
          </li>
        ) : (
          filtered.map((source) => {
            const site = websiteOf(source)
            const canEdit = source.adapter.family !== "paste"
            const canPick =
              source.adapter.family === "api" ||
              source.adapter.family === "scrape"
            const overridden = isBuiltinOverridden(source.id, userSources)
            const isUserOnly = !BUILTIN_SOURCES.some((b) => b.id === source.id)
            const selected =
              (asideMode?.kind === "edit" && asideMode.id === source.id) ||
              (asideMode?.kind === "pick" && asideMode.sourceId === source.id)
            const children = picksForSource(savedPicks, source.id)
            const isCollapsed = collapsed[source.id] === true
            return (
              <li
                key={source.id}
                data-testid={`source-row-${source.id}`}
                className={cn("flex flex-col", selected && "bg-muted/40")}
              >
                <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 flex-1 gap-2">
                    {canPick ? (
                      <button
                        type="button"
                        aria-label={isCollapsed ? "Expand" : "Collapse"}
                        data-testid={`source-toggle-${source.id}`}
                        className="mt-0.5 h-7 w-7 shrink-0 rounded-md text-sm text-muted-foreground hover:bg-muted"
                        onClick={() =>
                          setCollapsed((prev) => ({
                            ...prev,
                            [source.id]: !isCollapsed,
                          }))
                        }
                      >
                        {isCollapsed ? "▸" : "▾"}
                      </button>
                    ) : (
                      <span className="mt-0.5 inline-block w-7 shrink-0" />
                    )}
                    <button
                      type="button"
                      disabled={!canEdit}
                      className={cn(
                        "min-w-0 flex-1 space-y-1 text-left",
                        canEdit && "cursor-pointer"
                      )}
                      onClick={() => {
                        if (!canEdit) return
                        setAsideMode((current) =>
                          current?.kind === "edit" && current.id === source.id
                            ? null
                            : { kind: "edit", id: source.id }
                        )
                      }}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-heading text-sm font-medium text-foreground">
                          {source.name}
                        </span>
                        <StatusBadge status={source.status} />
                        <span className="text-xs text-muted-foreground">
                          {familyLabel(source.adapter.family)}
                          {source.supportsChapterRange
                            ? " · chapter range"
                            : ""}
                          {source.builtin && !overridden ? " · built-in" : ""}
                          {overridden ? " · edited" : ""}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Languages: {languagesLabel(source)}
                      </p>
                      {site ? (
                        <span className="block text-xs text-muted-foreground">
                          {site.replace(/^https?:\/\//, "")}
                        </span>
                      ) : (
                        <span className="block text-xs text-muted-foreground">
                          No website
                        </span>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {source.summary}
                      </p>
                    </button>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2 pl-9 sm:pl-0">
                    {canEdit ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-testid={`source-edit-${source.id}`}
                        onClick={() =>
                          setAsideMode({ kind: "edit", id: source.id })
                        }
                      >
                        Edit
                      </Button>
                    ) : null}
                    {overridden ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-testid={`source-reset-${source.id}`}
                        onClick={() => handleResetBuiltin(source.id)}
                      >
                        Reset
                      </Button>
                    ) : null}
                    {isUserOnly ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-testid={`source-remove-${source.id}`}
                        onClick={() => handleRemove(source.id)}
                      >
                        Remove
                      </Button>
                    ) : null}
                  </div>
                </div>

                {canPick && !isCollapsed ? (
                  <ul
                    className="space-y-1 border-t border-border/60 bg-muted/20 px-4 py-2 pb-3 pl-12"
                    data-testid={`source-picks-${source.id}`}
                  >
                    {children.map((pick) => (
                      <li
                        key={pick.id}
                        data-testid={`saved-pick-row-${pick.id}`}
                        className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">
                            {pick.title}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {pick.lastChapter} ch done · {pick.novelKey}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          data-testid={`saved-pick-remove-${pick.id}`}
                          onClick={() => handleRemovePick(pick.id)}
                        >
                          Remove
                        </Button>
                      </li>
                    ))}
                    {children.length === 0 ? (
                      <li className="px-2 py-1 text-xs text-muted-foreground">
                        No saved picks yet.
                      </li>
                    ) : null}
                    <li>
                      <button
                        type="button"
                        data-testid={`source-save-pick-${source.id}`}
                        onClick={() =>
                          setAsideMode({
                            kind: "pick",
                            sourceId: source.id,
                          })
                        }
                        className="mt-1 w-full rounded-md border border-dashed border-border px-2 py-1.5 text-left text-xs font-medium text-foreground hover:bg-muted"
                      >
                        + Save a pick
                      </button>
                    </li>
                  </ul>
                ) : null}
              </li>
            )
          })
        )}
        {hydrated && filtered.length === 0 ? (
          <li className="px-4 py-8 text-center text-sm text-muted-foreground">
            No sources match.
          </li>
        ) : null}
      </ul>
    </div>
  )
}
