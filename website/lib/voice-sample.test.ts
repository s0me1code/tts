import { describe, expect, it } from "vitest"

import {
  absoluteSiteSampleUrl,
  helperSampleUrl,
  siteSampleUrl,
} from "./voice-sample"

describe("voice sample URLs", () => {
  it("builds site stream path", () => {
    expect(siteSampleUrl("abc", "processed")).toBe(
      "/api/voices/abc/sample?kind=processed"
    )
  })

  it("builds absolute site URL for helper download", () => {
    expect(absoluteSiteSampleUrl("abc", "original", "http://localhost:3000")).toBe(
      "http://localhost:3000/api/voices/abc/sample?kind=original"
    )
  })

  it("builds helper local sample URL", () => {
    expect(helperSampleUrl("abc", "processed", "http://127.0.0.1:8000")).toBe(
      "http://127.0.0.1:8000/voice-samples/abc/processed"
    )
  })
})
