"use client"

import * as React from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  helperSearchNovels,
  type ContentSearchResult,
} from "@/lib/helper"
import {
  createSavedPick,
  defaultLanguageCode,
  languageFilterValue,
  selectableLanguages,
  sourceSupportsLanguagePicker,
  type ContentSource,
  type SavedPick,
} from "@/lib/sources"

export function SavedPickAside({
  site,
  initialLanguageCode,
  onClose,
  onSaved,
}: {
  site: ContentSource
  initialLanguageCode?: string
  onClose: () => void
  onSaved: (pick: SavedPick) => void
}) {
  const langs = selectableLanguages(site)
  const showLang = sourceSupportsLanguagePicker(site)
  const [languageCode, setLanguageCode] = React.useState(
    () =>
      (initialLanguageCode &&
        langs.some((l) => l.code === initialLanguageCode) &&
        initialLanguageCode) ||
      defaultLanguageCode(site)
  )
  const [query, setQuery] = React.useState("")
  const [searching, setSearching] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [results, setResults] = React.useState<ContentSearchResult[]>([])

  async function onSearch(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const q = query.trim()
    if (!q) {
      setError("Enter a search query.")
      return
    }
    if (site.adapter.family === "paste") {
      setError("Free Text does not support novel search.")
      return
    }
    setSearching(true)
    const filter = languageFilterValue(site, languageCode)
    const result = await helperSearchNovels({
      adapter: site.adapter as unknown as Record<string, unknown>,
      query: q,
      languageFilter: filter,
    })
    setSearching(false)
    if (!result.ok) {
      setError(result.error)
      setResults([])
      return
    }
    setResults(result.results)
    if (result.results.length === 0) {
      setError("No novels found.")
    }
  }

  function onConfirm(item: ContentSearchResult) {
    try {
      const pick = createSavedPick({
        sourceId: site.id,
        title: item.title,
        novelKey: item.novelKey,
        languageCode,
      })
      onSaved(pick)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save pick")
    }
  }

  return (
    <div
      className="flex h-full min-h-0 flex-col"
      data-testid="saved-pick-aside"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
        <h2 className="font-heading text-base font-medium text-foreground">
          New {site.name} pick
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close"
        >
          <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
        </Button>
      </div>

      <form
        onSubmit={(e) => void onSearch(e)}
        className="flex shrink-0 flex-col gap-2 border-b border-border p-4"
      >
        {showLang ? (
          <div className="grid gap-1.5" data-testid="saved-pick-language">
            <Label htmlFor="saved-pick-lang">Language</Label>
            <Select
              value={languageCode}
              onValueChange={(next) => {
                if (next == null) return
                setLanguageCode(String(next))
                setResults([])
              }}
            >
              <SelectTrigger
                id="saved-pick-lang"
                data-testid="saved-pick-lang-trigger"
                className="w-full"
              >
                <SelectValue>
                  {langs.find((l) => l.code === languageCode)?.label ??
                    languageCode}
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="start" alignItemWithTrigger={false}>
                {langs.map((lang) => (
                  <SelectItem key={lang.code} value={lang.code}>
                    {lang.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
        <Label htmlFor="saved-pick-search">Search novels</Label>
        <div className="flex gap-2">
          <Input
            id="saved-pick-search"
            data-testid="saved-pick-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Title…"
          />
          <Button
            type="submit"
            disabled={searching}
            data-testid="saved-pick-search-submit"
          >
            {searching ? "…" : "Search"}
          </Button>
        </div>
        {error ? (
          <p className="text-xs text-destructive" data-testid="saved-pick-error">
            {error}
          </p>
        ) : null}
      </form>

      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
        {results.map((item) => (
          <button
            key={item.novelKey}
            type="button"
            data-testid={`saved-pick-result-${item.novelKey}`}
            onClick={() => onConfirm(item)}
            className="flex w-full flex-col gap-0.5 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-muted"
          >
            <span className="font-medium text-foreground">{item.title}</span>
            <span className="text-xs text-muted-foreground">
              {item.novelKey}
            </span>
          </button>
        ))}
        {!searching && results.length === 0 && !error ? (
          <p className="px-2 py-4 text-sm text-muted-foreground">
            Search to find a novel on {site.name}.
          </p>
        ) : null}
      </div>
    </div>
  )
}
