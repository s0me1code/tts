"use client"

import { create } from "zustand"

import type { BrowseFilterFacets, FacetSource } from "@/lib/browse-filter-facets"

const emptyFacets: BrowseFilterFacets = {
  genders: [],
  languages: [],
  engines: [],
  deliveries: [],
  models: [],
  voices: [],
  sources: [],
}

type BrowseFilterFacetsStore = BrowseFilterFacets & {
  seeded: boolean
  seed: (facets: BrowseFilterFacets) => void
  setSources: (sources: FacetSource[]) => void
}

export const useBrowseFilterFacets = create<BrowseFilterFacetsStore>(
  (set) => ({
    ...emptyFacets,
    seeded: false,
    seed: (facets) =>
      set({
        ...facets,
        seeded: true,
      }),
    setSources: (sources) => set({ sources }),
  })
)
