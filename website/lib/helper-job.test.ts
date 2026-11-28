import { describe, expect, it } from "vitest"

import { parseJob } from "./helper"

describe("parseJob phase", () => {
  it("accepts phase from the helper API payload", () => {
    const job = parseJob({
      id: "job-1",
      status: "running",
      phase: "translating",
      progress: 0.42,
      text: "Hello",
      voice_id: "v1",
      engine_voice_id: "af_heart",
      model_id: "kokoro",
      word_count: 1,
    })
    expect(job).not.toBeNull()
    expect(job?.phase).toBe("translating")
    expect(job?.progress).toBe(0.42)
  })

  it("defaults phase to null when missing", () => {
    const job = parseJob({
      id: "job-2",
      status: "waiting",
      progress: 0,
    })
    expect(job).not.toBeNull()
    expect(job?.phase).toBeNull()
  })
})
