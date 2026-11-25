import { describe, expect, it } from "vitest"

import { formatModelSize } from "./helper"

describe("helper model client", () => {
  it("formats model size for the install prompt", () => {
    expect(formatModelSize(360_000_000)).toMatch(/MB|GB/)
    expect(formatModelSize(360_000_000)).toBe("343 MB")
  })
})
