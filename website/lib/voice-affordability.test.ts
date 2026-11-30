import { describe, expect, it } from "vitest"

import { affordabilityForVoice } from "./voice-affordability"

describe("voice affordability", () => {
  it("marks Piper as local free", () => {
    const a = affordabilityForVoice({ modelId: "piper", engine: "piper" })
    expect(a.delivery).toBe("local")
    expect(a.freeTierNote).toMatch(/Local/)
  })

  it("marks Azure as cloud with free-tier note", () => {
    const a = affordabilityForVoice({
      modelId: "azure-neural-de",
      engine: "azure",
    })
    expect(a.delivery).toBe("cloud")
    expect(a.freeTierNote).toMatch(/0\.5M/)
    expect(a.tryUrl).toContain("voicegallery")
  })

  it("marks XTTS as non-commercial", () => {
    const a = affordabilityForVoice({ modelId: "xtts-v2", engine: "xtts" })
    expect(a.delivery).toBe("nc")
    expect(a.freeTierNote).toMatch(/non-commercial/i)
  })
})
