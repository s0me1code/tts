"use client"

import * as React from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { helperFetchLanguages } from "@/lib/helper"
import {
  ARCHIVE_API_PATHS,
  ARCHIVE_LANGUAGES,
  createUserSource,
  loadSavedPicks,
  makeLanguage,
  languageOrigin,
  mergeDiscoveredLanguages,
  normalizeBaseUrl,
  picksForSource,
  PHOENIX_LANGUAGES,
  PHOENIX_SCRAPE_PATHS,
  updateUserSource,
  type ContentSource,
  type NewSourceInput,
  type SourceLanguage,
} from "@/lib/sources"
import { cn } from "@/lib/utils"

type FamilyChoice = "api" | "scrape"

const SUGGESTED_LANGS: SourceLanguage[] = [
  ...PHOENIX_LANGUAGES,
  { code: "ko", label: "Korean", filterValue: "2", origin: "catalog" },
  { code: "other", label: "Other", origin: "catalog" },
]

function emptyForm(family: FamilyChoice = "api") {
  return {
    family,
    name: "",
    baseUrl: "",
    languages: family === "api" ? [...ARCHIVE_LANGUAGES] : [...PHOENIX_LANGUAGES],
    showPaths: false,
    searchPath:
      family === "api"
        ? ARCHIVE_API_PATHS.searchPath
        : PHOENIX_SCRAPE_PATHS.searchPath,
    novelPath: ARCHIVE_API_PATHS.novelPath,
    chapterPath: ARCHIVE_API_PATHS.chapterPath,
    novelPathPattern: PHOENIX_SCRAPE_PATHS.novelPathPattern,
    chapterPathPattern: PHOENIX_SCRAPE_PATHS.chapterPathPattern,
    chaptersAjaxPath: PHOENIX_SCRAPE_PATHS.chaptersAjaxPath,
  }
}

function formFromSource(source: ContentSource) {
  if (source.adapter.family === "paste") {
    return emptyForm("api")
  }
  const family = source.adapter.family
  const base = emptyForm(family)
  return {
    ...base,
    name: source.name,
    baseUrl: source.adapter.baseUrl,
    languages: [...source.languages],
    searchPath: source.adapter.searchPath,
    novelPath:
      source.adapter.family === "api"
        ? source.adapter.novelPath
        : ARCHIVE_API_PATHS.novelPath,
    chapterPath:
      source.adapter.family === "api"
        ? source.adapter.chapterPath
        : ARCHIVE_API_PATHS.chapterPath,
    novelPathPattern:
      source.adapter.family === "scrape"
        ? source.adapter.novelPathPattern
        : PHOENIX_SCRAPE_PATHS.novelPathPattern,
    chapterPathPattern:
      source.adapter.family === "scrape"
        ? source.adapter.chapterPathPattern
        : PHOENIX_SCRAPE_PATHS.chapterPathPattern,
    chaptersAjaxPath:
      source.adapter.family === "scrape"
        ? source.adapter.chaptersAjaxPath
        : PHOENIX_SCRAPE_PATHS.chaptersAjaxPath,
  }
}

export function SourceEditorAside({
  editing,
  onClose,
  onSave,
}: {
  /** null = add mode */
  editing: ContentSource | null
  onClose: () => void
  onSave: (source: ContentSource) => void
}) {
  const isEdit = editing != null
  const [family, setFamily] = React.useState<FamilyChoice>("api")
  const [name, setName] = React.useState("")
  const [baseUrl, setBaseUrl] = React.useState("")
  const [languages, setLanguages] = React.useState<SourceLanguage[]>([])
  const [showPaths, setShowPaths] = React.useState(false)
  const [searchPath, setSearchPath] = React.useState("")
  const [novelPath, setNovelPath] = React.useState("")
  const [chapterPath, setChapterPath] = React.useState("")
  const [novelPathPattern, setNovelPathPattern] = React.useState("")
  const [chapterPathPattern, setChapterPathPattern] = React.useState("")
  const [chaptersAjaxPath, setChaptersAjaxPath] = React.useState("")
  const [langLabel, setLangLabel] = React.useState("")
  const [langCode, setLangCode] = React.useState("")
  const [langFilter, setLangFilter] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [probeNovelKey, setProbeNovelKey] = React.useState("")
  const [fetchingLangs, setFetchingLangs] = React.useState(false)
  const [discoveredLangs, setDiscoveredLangs] = React.useState<
    Array<{ code: string; label: string }>
  >([])
  const [selectedDiscovered, setSelectedDiscovered] = React.useState<
    Set<string>
  >(() => new Set())
  const [discoveredFilter, setDiscoveredFilter] = React.useState("")

  React.useEffect(() => {
    const next = editing ? formFromSource(editing) : emptyForm("api")
    setFamily(next.family)
    setName(next.name)
    setBaseUrl(next.baseUrl)
    setLanguages(next.languages)
    setShowPaths(false)
    setSearchPath(next.searchPath)
    setNovelPath(next.novelPath)
    setChapterPath(next.chapterPath)
    setNovelPathPattern(next.novelPathPattern)
    setChapterPathPattern(next.chapterPathPattern)
    setChaptersAjaxPath(next.chaptersAjaxPath)
    setLangLabel("")
    setLangCode("")
    setLangFilter("")
    setError(null)
    setDiscoveredLangs([])
    setSelectedDiscovered(new Set())
    setDiscoveredFilter("")
    if (editing) {
      const picks = picksForSource(loadSavedPicks(), editing.id)
      setProbeNovelKey(picks[0]?.novelKey ?? "")
    } else {
      setProbeNovelKey("")
    }
  }, [editing])

  function applyFamilyDefaults(next: FamilyChoice) {
    if (isEdit) {
      setFamily(next)
      setSearchPath(
        next === "api"
          ? ARCHIVE_API_PATHS.searchPath
          : PHOENIX_SCRAPE_PATHS.searchPath
      )
      if (next === "api") {
        setNovelPath(ARCHIVE_API_PATHS.novelPath)
        setChapterPath(ARCHIVE_API_PATHS.chapterPath)
      } else {
        setNovelPathPattern(PHOENIX_SCRAPE_PATHS.novelPathPattern)
        setChapterPathPattern(PHOENIX_SCRAPE_PATHS.chapterPathPattern)
        setChaptersAjaxPath(PHOENIX_SCRAPE_PATHS.chaptersAjaxPath)
      }
      return
    }
    const blank = emptyForm(next)
    setFamily(blank.family)
    setLanguages(blank.languages)
    setSearchPath(blank.searchPath)
    setNovelPath(blank.novelPath)
    setChapterPath(blank.chapterPath)
    setNovelPathPattern(blank.novelPathPattern)
    setChapterPathPattern(blank.chapterPathPattern)
    setChaptersAjaxPath(blank.chaptersAjaxPath)
  }

  function removeLanguage(code: string) {
    setLanguages((prev) => prev.filter((l) => l.code !== code))
  }

  function addLanguage(lang: SourceLanguage) {
    setLanguages((prev) => {
      if (prev.some((l) => l.code === lang.code)) return prev
      return [...prev, lang]
    })
  }

  function handleAddCustomLanguage() {
    setError(null)
    try {
      const lang = makeLanguage({
        label: langLabel,
        code: langCode || undefined,
        filterValue: langFilter || undefined,
      })
      if (languages.some((l) => l.code === lang.code)) {
        throw new Error(`Language “${lang.code}” is already listed`)
      }
      addLanguage(lang)
      setLangLabel("")
      setLangCode("")
      setLangFilter("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add language")
    }
  }

  function buildScrapeAdapterDraft(): Record<string, unknown> | null {
    if (family !== "scrape") return null
    const normalized = normalizeBaseUrl(baseUrl)
    if (!normalized) return null
    return {
      family: "scrape",
      baseUrl: normalized,
      searchPath: searchPath.trim() || PHOENIX_SCRAPE_PATHS.searchPath,
      novelPathPattern:
        novelPathPattern.trim() || PHOENIX_SCRAPE_PATHS.novelPathPattern,
      chapterPathPattern:
        chapterPathPattern.trim() || PHOENIX_SCRAPE_PATHS.chapterPathPattern,
      chaptersAjaxPath:
        chaptersAjaxPath.trim() || PHOENIX_SCRAPE_PATHS.chaptersAjaxPath,
    }
  }

  async function handleFetchLanguages() {
    setError(null)
    const adapter = buildScrapeAdapterDraft()
    if (!adapter) {
      setError("Set a base URL before fetching languages.")
      return
    }
    const novelKey = probeNovelKey.trim()
    if (!novelKey) {
      setError("Enter a probe novel slug (or save a pick under this source).")
      return
    }
    setFetchingLangs(true)
    try {
      const result = await helperFetchLanguages({ adapter, novelKey, chapter: 1 })
      if (!result.ok) {
        setError(result.error)
        setDiscoveredLangs([])
        setSelectedDiscovered(new Set())
        return
      }
      setDiscoveredLangs(result.languages)
      setSelectedDiscovered(new Set())
      setDiscoveredFilter("")
    } finally {
      setFetchingLangs(false)
    }
  }

  const filteredDiscoveredLangs = React.useMemo(() => {
    const q = discoveredFilter.trim().toLowerCase()
    if (!q) return discoveredLangs
    return discoveredLangs.filter(
      (lang) =>
        lang.label.toLowerCase().includes(q) ||
        lang.code.toLowerCase().includes(q)
    )
  }, [discoveredLangs, discoveredFilter])

  function toggleDiscovered(code: string) {
    setSelectedDiscovered((prev) => {
      const next = new Set(prev)
      if (next.has(code)) next.delete(code)
      else next.add(code)
      return next
    })
  }

  function selectFilteredDiscovered() {
    const already = new Set(languages.map((l) => l.code))
    setSelectedDiscovered((prev) => {
      const next = new Set(prev)
      for (const lang of filteredDiscoveredLangs) {
        if (!already.has(lang.code)) next.add(lang.code)
      }
      return next
    })
  }

  function clearFilteredDiscovered() {
    const visible = new Set(filteredDiscoveredLangs.map((l) => l.code))
    setSelectedDiscovered((prev) => {
      const next = new Set(prev)
      for (const code of visible) next.delete(code)
      return next
    })
  }

  function handleAddDiscoveredLanguages() {
    setError(null)
    if (selectedDiscovered.size === 0) {
      setError("Select at least one discovered language to add.")
      return
    }
    setLanguages((prev) =>
      mergeDiscoveredLanguages(prev, discoveredLangs, selectedDiscovered)
    )
    setDiscoveredLangs([])
    setSelectedDiscovered(new Set())
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      const input: NewSourceInput = {
        name,
        family,
        baseUrl,
        languages,
        paths:
          family === "api"
            ? { searchPath, novelPath, chapterPath }
            : {
                searchPath,
                novelPathPattern,
                chapterPathPattern,
                chaptersAjaxPath,
              },
      }
      const saved = editing
        ? updateUserSource(editing, input)
        : createUserSource(input)
      onSave(saved)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save source")
    }
  }

  const suggestions = SUGGESTED_LANGS.filter(
    (s) => !languages.some((l) => l.code === s.code)
  )

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="source-editor-aside">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
        <h2 className="font-heading text-base font-medium text-foreground">
          {isEdit ? "Edit source" : "Add source"}
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close source editor"
        >
          <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
        </Button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 text-sm"
      >
        <p className="text-xs text-muted-foreground">
          {isEdit
            ? "API and scrape both batch chapters x–y."
            : "API = Archive JSON; Scrape = Phoenix HTML. Both support search → chapters x–y."}
        </p>

        <div className="grid gap-2">
          <Label>Family</Label>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["api", "API"],
                ["scrape", "Scrape"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                data-testid={`source-family-${value}`}
                onClick={() => applyFamilyDefaults(value)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm ring-1 transition-colors",
                  family === value
                    ? "bg-primary text-primary-foreground ring-primary"
                    : "bg-muted/60 text-foreground/80 ring-transparent hover:bg-muted"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="source-name">Name</Label>
          <Input
            id="source-name"
            data-testid="source-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="My novel site"
            required
          />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="source-base-url">Base URL</Label>
          <Input
            id="source-base-url"
            data-testid="source-base-url"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder={
              family === "api"
                ? "https://novelarchive.st"
                : "https://novelphoenix.com"
            }
            required
          />
        </div>

        <div className="grid gap-2">
          <Label>Languages</Label>
          <p className="text-xs text-muted-foreground">
            Languages this source supports. Kitchen dual language and voice
            filters use these codes.
          </p>
          {languages.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No languages yet — add at least one.
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2" data-testid="source-lang-list">
              {languages.map((lang) => (
                <li
                  key={lang.code}
                  className="flex items-center gap-1 rounded-md bg-muted/70 px-2 py-1 text-xs text-foreground"
                >
                  <span>
                    {lang.label}
                    <span className="text-muted-foreground">
                      {" "}
                      ({lang.code}
                      {lang.filterValue ? ` · ${lang.filterValue}` : ""}
                      {languageOrigin(lang) === "langselector"
                        ? " · translate"
                        : ""}
                      )
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${lang.label}`}
                    data-testid={`source-lang-remove-${lang.code}`}
                    className="rounded px-1 text-muted-foreground hover:bg-background hover:text-foreground"
                    onClick={() => removeLanguage(lang.code)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}

          {suggestions.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  data-testid={`source-lang-suggest-${lang.code}`}
                  className="rounded-md px-2 py-1 text-xs text-muted-foreground ring-1 ring-border hover:bg-muted hover:text-foreground"
                  onClick={() => addLanguage(lang)}
                >
                  + {lang.label}
                </button>
              ))}
            </div>
          ) : null}

          {family === "scrape" ? (
            <div
              className="grid gap-2 rounded-xl border border-border bg-muted/30 p-3"
              data-testid="source-fetch-languages"
            >
              <p className="text-xs text-muted-foreground">
                Fetch languages from the site’s chapter{" "}
                <code className="text-[11px]">#langselector</code> (same menu
                as Novel Phoenix). Uses a probe chapter page.
              </p>
              <div className="grid gap-1">
                <Label htmlFor="source-probe-novel" className="text-xs">
                  Probe novel slug
                </Label>
                <Input
                  id="source-probe-novel"
                  data-testid="source-probe-novel"
                  value={probeNovelKey}
                  onChange={(e) => setProbeNovelKey(e.target.value)}
                  placeholder="shadow-slave"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="source-lang-fetch"
                disabled={fetchingLangs}
                onClick={() => void handleFetchLanguages()}
              >
                {fetchingLangs ? "Fetching…" : "Fetch languages"}
              </Button>
              {discoveredLangs.length > 0 ? (
                <div className="grid gap-2" data-testid="source-lang-discovered">
                  <p className="text-xs text-muted-foreground">
                    Choose which languages to add to this source. Existing
                    catalog langs (with search filters) are kept as-is.
                  </p>
                  <Input
                    data-testid="source-lang-discovered-filter"
                    value={discoveredFilter}
                    onChange={(e) => setDiscoveredFilter(e.target.value)}
                    placeholder="Search languages…"
                    aria-label="Search discovered languages"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid="source-lang-select-filtered"
                      className="text-xs text-muted-foreground underline-offset-2 hover:underline"
                      onClick={selectFilteredDiscovered}
                    >
                      Select shown
                    </button>
                    <button
                      type="button"
                      data-testid="source-lang-clear-filtered"
                      className="text-xs text-muted-foreground underline-offset-2 hover:underline"
                      onClick={clearFilteredDiscovered}
                    >
                      Clear shown
                    </button>
                    <span className="text-xs text-muted-foreground">
                      {selectedDiscovered.size} selected ·{" "}
                      {filteredDiscoveredLangs.length}/{discoveredLangs.length}{" "}
                      shown
                    </span>
                  </div>
                  <ul className="max-h-40 space-y-1 overflow-y-auto">
                    {filteredDiscoveredLangs.length === 0 ? (
                      <li className="px-2 py-1 text-xs text-muted-foreground">
                        No languages match “{discoveredFilter.trim()}”.
                      </li>
                    ) : null}
                    {filteredDiscoveredLangs.map((lang) => {
                      const already = languages.some((l) => l.code === lang.code)
                      const checked =
                        already || selectedDiscovered.has(lang.code)
                      return (
                        <li key={lang.code}>
                          <label
                            className={cn(
                              "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-xs",
                              already
                                ? "text-muted-foreground"
                                : "text-foreground hover:bg-muted/60"
                            )}
                          >
                            <input
                              type="checkbox"
                              data-testid={`source-lang-discovered-${lang.code}`}
                              checked={checked}
                              disabled={already}
                              onChange={() => toggleDiscovered(lang.code)}
                              className="size-3.5 accent-primary"
                            />
                            <span>
                              {lang.label}{" "}
                              <span className="text-muted-foreground">
                                ({lang.code}
                                {already ? " · already listed" : ""})
                              </span>
                            </span>
                          </label>
                        </li>
                      )
                    })}
                  </ul>
                  <Button
                    type="button"
                    size="sm"
                    data-testid="source-lang-add-discovered"
                    onClick={handleAddDiscoveredLanguages}
                  >
                    Add selected
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="grid gap-2 rounded-xl border border-border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">
              Custom language — add languages this site can offer in Kitchen.
            </p>
            <div className="grid gap-1">
              <Label htmlFor="source-lang-label" className="text-xs">
                Label
              </Label>
              <p className="text-[11px] text-muted-foreground">
                Shown in Kitchen language dropdowns (e.g. Chinese).
              </p>
              <Input
                id="source-lang-label"
                data-testid="source-lang-label"
                value={langLabel}
                onChange={(e) => setLangLabel(e.target.value)}
                placeholder="Chinese"
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="source-lang-code" className="text-xs">
                Code
              </Label>
              <p className="text-[11px] text-muted-foreground">
                Stable id used to match voices (`en`, `zh`, `ja`, …).
              </p>
              <Input
                id="source-lang-code"
                data-testid="source-lang-code"
                value={langCode}
                onChange={(e) => setLangCode(e.target.value)}
                placeholder="zh"
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="source-lang-filter" className="text-xs">
                Filter value
              </Label>
              <p className="text-[11px] text-muted-foreground">
                Site search filter only (Phoenix `country` id). Not used to fetch
                a second native chapter body for the same novel.
              </p>
              <Input
                id="source-lang-filter"
                data-testid="source-lang-filter"
                value={langFilter}
                onChange={(e) => setLangFilter(e.target.value)}
                placeholder="1"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="source-lang-add"
              onClick={handleAddCustomLanguage}
            >
              Add language
            </Button>
          </div>
        </div>

        <div className="grid gap-2">
          <button
            type="button"
            className="justify-self-start text-xs text-muted-foreground underline-offset-2 hover:underline"
            onClick={() => setShowPaths((v) => !v)}
          >
            {showPaths ? "Hide path templates" : "Edit path templates"}
          </button>
          {showPaths ? (
            <div className="grid gap-2 rounded-xl border border-border p-3">
              <div className="grid gap-1">
                <Label htmlFor="path-search">Search path</Label>
                <Input
                  id="path-search"
                  className="font-mono text-xs"
                  value={searchPath}
                  onChange={(e) => setSearchPath(e.target.value)}
                />
              </div>
              {family === "api" ? (
                <>
                  <div className="grid gap-1">
                    <Label htmlFor="path-novel">Novel path</Label>
                    <Input
                      id="path-novel"
                      className="font-mono text-xs"
                      value={novelPath}
                      onChange={(e) => setNovelPath(e.target.value)}
                    />
                  </div>
                  <div className="grid gap-1">
                    <Label htmlFor="path-chapter">Chapter path</Label>
                    <Input
                      id="path-chapter"
                      className="font-mono text-xs"
                      value={chapterPath}
                      onChange={(e) => setChapterPath(e.target.value)}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid gap-1">
                    <Label htmlFor="path-novel-pat">Novel path pattern</Label>
                    <Input
                      id="path-novel-pat"
                      className="font-mono text-xs"
                      value={novelPathPattern}
                      onChange={(e) => setNovelPathPattern(e.target.value)}
                    />
                  </div>
                  <div className="grid gap-1">
                    <Label htmlFor="path-chapter-pat">
                      Chapter path pattern
                    </Label>
                    <Input
                      id="path-chapter-pat"
                      className="font-mono text-xs"
                      value={chapterPathPattern}
                      onChange={(e) => setChapterPathPattern(e.target.value)}
                    />
                  </div>
                  <div className="grid gap-1">
                    <Label htmlFor="path-ajax">Chapters ajax path</Label>
                    <Input
                      id="path-ajax"
                      className="font-mono text-xs"
                      value={chaptersAjaxPath}
                      onChange={(e) => setChaptersAjaxPath(e.target.value)}
                    />
                  </div>
                </>
              )}
            </div>
          ) : null}
        </div>

        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        <div className="mt-auto flex flex-col gap-2 pt-2">
          <Button type="submit" data-testid="source-save-submit">
            {isEdit ? "Save changes" : "Add source"}
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </form>
    </div>
  )
}
