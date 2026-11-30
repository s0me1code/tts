import { describe, expect, it } from "vitest"

import {
  stripLocaleFromVoiceName,
  voiceLanguageDisplay,
} from "@/lib/voice-language-display"

describe("voiceLanguageDisplay", () => {
  it("maps American English to US flag and EN-US", () => {
    expect(voiceLanguageDisplay("American English")).toEqual({
      flag: "🇺🇸",
      prefix: "EN-US",
    })
  })

  it("returns null for unknown tags", () => {
    expect(voiceLanguageDisplay("Klingon")).toBeNull()
  })
})

describe("stripLocaleFromVoiceName", () => {
  it("strips matching language parenthetical", () => {
    expect(
      stripLocaleFromVoiceName("Aiden (American English)", "American English")
    ).toBe("Aiden")
  })

  it("strips known locales without an explicit tag", () => {
    expect(stripLocaleFromVoiceName("Aiden (American English)")).toBe("Aiden")
  })

  it("leaves plain names alone", () => {
    expect(stripLocaleFromVoiceName("Adam", "American English")).toBe("Adam")
  })
})
