import { describe, expect, it } from "vitest"

import {
  browseVoiceFiltersToSearchParams,
  parseBrowseVoiceFilters,
} from "./browse-voice-filters"

describe("browse voice filters", () => {
  it("round-trips through search params", () => {
    const params = browseVoiceFiltersToSearchParams({
      search: "Heart",
      genders: ["Female"],
      languages: ["American English"],
    })
    expect(params.get("q")).toBe("Heart")
    expect(params.getAll("gender")).toEqual(["Female"])
    expect(params.getAll("lang")).toEqual(["American English"])

    const parsed = parseBrowseVoiceFilters(params)
    expect(parsed).toEqual({
      search: "Heart",
      genders: ["Female"],
      languages: ["American English"],
    })
  })

  it("returns null when URL has no filter keys", () => {
    expect(parseBrowseVoiceFilters(new URLSearchParams())).toBeNull()
  })
})
