"use client"

import * as React from "react"

import type { BrowseFilterFacets } from "@/lib/browse-filter-facets"
import { listSources, loadUserSources } from "@/lib/sources"
import { useBrowseFilterFacets } from "@/stores/browse-filter-facets"

export function BrowseFilterFacetsProvider({
  seed,
  children,
}: {
  seed: BrowseFilterFacets
  children: React.ReactNode
}) {
  const seedStore = useBrowseFilterFacets((s) => s.seed)
  const setSources = useBrowseFilterFacets((s) => s.setSources)

  React.useEffect(() => {
    seedStore(seed)
  }, [seed, seedStore])

  React.useEffect(() => {
    setSources(
      listSources(loadUserSources()).map((s) => ({ id: s.id, name: s.name }))
    )
  }, [setSources])

  return children
}
